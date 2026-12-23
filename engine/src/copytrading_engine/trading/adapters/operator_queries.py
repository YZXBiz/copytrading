"""Project committed source, parser and account evidence for the private UI."""

import datetime as dt
import functools
import hashlib
import json
import sqlite3
import time
from collections.abc import Callable, Hashable
from contextlib import closing
from pathlib import Path
from typing import Literal

from copytrading_engine.execution.adapters.sqlite_ledger import (
    EXECUTION_SCHEMA,
    decode_ledger_snapshot,
    feed_events,
    message_events,
)
from copytrading_engine.execution.domain.events import JournalEvent
from copytrading_engine.execution.domain.ledger_state import LedgerSnapshot
from copytrading_engine.execution.domain.manual_commands import (
    ManualRefusal,
    ManualSourceEvidence,
)
from copytrading_engine.execution.presentation.account_feed import AccountFeedPage, account_feed
from copytrading_engine.execution.presentation.guru_performance import REPLAY_KINDS
from copytrading_engine.execution.presentation.operator_views import (
    AccountEventPage,
    AccountOverview,
    account_overview,
    event_page,
)
from copytrading_engine.parsing.sqlite import record_owner_correction
from copytrading_engine.shared.raw_message import RawMessage
from copytrading_engine.shared.signals import Instruction, StockSignal
from copytrading_engine.trading.adapters.account_records import delete_record
from copytrading_engine.trading.presentation.operator_models import (
    GuruPost,
    RejectedSourceActivity,
    SourceActivity,
    SourceActivityPage,
    SourceAttachmentEvidence,
    SourceEmbedEvidence,
    SourceEmbedField,
    SourceEventEvidence,
)


def _has_table(db: sqlite3.Connection, name: str) -> bool:
    row = db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)
    ).fetchone()
    return row is not None


def _moment(value: object) -> dt.datetime | None:
    """A stored time as an aware moment: ISO text, or epoch seconds from older rows."""
    if value is None:
        return None
    if isinstance(value, int | float):
        return dt.datetime.fromtimestamp(value, dt.UTC)
    moment = dt.datetime.fromisoformat(str(value))
    return moment if moment.tzinfo else moment.replace(tzinfo=dt.UTC)


def source_page(
    database: Path,
    *,
    before_seq: int | None,
    limit: int,
    source_ids: tuple[str, ...] | None = None,
    channel: tuple[str, str] | None = None,
    channels: tuple[tuple[str, str], ...] | None = None,
) -> SourceActivityPage:
    """A page of posts, newest first; given `channel` (source, channel ID), only the posts read
    for that channel's guru, with no rejected posts; given `channels`, only the posts of those
    channels; or, given `source_ids`, exactly those posts however old, with no page and no
    rejected posts."""
    if source_ids is None:
        if not 1 <= limit <= 100 or (before_seq is not None and before_seq < 1):
            raise ValueError("Invalid source activity page")
        where, bound = "(? IS NULL OR capture.seq < ?)", (before_seq, before_seq)
        if channel is not None:
            # A post is its channel's guru's once it was read for a guru (StockSignal.guru).
            where += (
                " AND substr(capture.id,1,?)=?"
                " AND json_extract(parser.result,'$.guru_id') IS NOT NULL"
            )
            prefix = f"{channel[0]}:{channel[1]}:"
            bound = (*bound, len(prefix), prefix)
        if channels is not None:
            # Only the channels the setup follows: a page of other channels' posts is read for
            # nothing and makes a month of Activity many pages long.
            prefixes = tuple(f"{source}:{channel_id}:" for source, channel_id in channels)
            where += (
                " AND (" + (" OR ".join("substr(capture.id,1,?)=?" for _ in prefixes) or "0") + ")"
            )
            bound = (*bound, *(value for prefix in prefixes for value in (len(prefix), prefix)))
    else:
        limit = max(1, len(source_ids))
        where = f"capture.id IN ({','.join('?' for _ in source_ids)})"
        bound = source_ids
    if not database.exists():
        return SourceActivityPage(items=(), rejected_items=())
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
        # The self-test store creates the database before processing first opens the source store.
        if not _has_table(db, "source_captures"):
            return SourceActivityPage(items=(), rejected_items=())
        rows = db.execute(
            "SELECT capture.seq,capture.id,capture.payload,capture.source_at,"
            "capture.captured_at,capture.mode,capture.confirmed,parser.result,"
            "delivery.delivered_at,event.event_payload,event.capture_status,event.payload_bytes,"
            "parser.enqueued_at,parser.completed_at "
            "FROM source_captures capture LEFT JOIN parser_inbox parser ON parser.id=capture.id "
            "LEFT JOIN parser_signal_deliveries delivery ON delivery.message_id=capture.id "
            "LEFT JOIN source_event_evidence event ON event.source_id=capture.id "
            f"WHERE {where} ORDER BY capture.seq DESC LIMIT ?",
            (*bound, limit),
        ).fetchall()
        rejected_rows = (
            []
            if source_ids is not None or channel is not None
            else db.execute(
                "SELECT rejected.id,rejected.payload,rejected.reason,rejected.rejected_at,"
                "event.event_payload,event.capture_status,event.payload_bytes "
                "FROM source_rejected rejected LEFT JOIN source_event_evidence event "
                "ON event.source_id=rejected.id ORDER BY rejected.rejected_at DESC,"
                "rejected.id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        )
        found_ids = tuple(row[1] for row in rows)
        attachment_rows = ()
        if found_ids:
            placeholders = ",".join("?" for _ in found_ids)
            attachment_rows = db.execute(
                "SELECT source_id,evidence_id,attachment_id,filename,content_type,declared_size,"
                "capture_status,byte_size,sha256,omitted_count "
                f"FROM source_attachment_evidence WHERE source_id IN ({placeholders}) "
                "ORDER BY source_id,attachment_id",
                found_ids,
            ).fetchall()
        rejected_ids = tuple(row[0] for row in rejected_rows)
        rejected_attachment_rows = ()
        if rejected_ids:
            placeholders = ",".join("?" for _ in rejected_ids)
            rejected_attachment_rows = db.execute(
                "SELECT source_id,evidence_id,attachment_id,filename,content_type,declared_size,"
                "capture_status,byte_size,sha256,omitted_count "
                f"FROM source_rejected_attachment_evidence WHERE source_id IN ({placeholders}) "
                "ORDER BY source_id,attachment_id",
                rejected_ids,
            ).fetchall()
    attachments_by_source: dict[str, list[SourceAttachmentEvidence]] = {
        source_id: [] for source_id in found_ids
    }
    for row in attachment_rows:
        attachments_by_source[row[0]].append(
            SourceAttachmentEvidence(
                evidence_id=row[1],
                attachment_id=row[2],
                filename=row[3],
                content_type=row[4],
                declared_size=int(row[5]),
                status=row[6],
                byte_size=int(row[7]) if row[7] is not None else None,
                sha256=row[8],
                omitted_count=int(row[9]),
            )
        )
    rejected_attachments_by_source: dict[str, list[SourceAttachmentEvidence]] = {
        source_id: [] for source_id in rejected_ids
    }
    for row in rejected_attachment_rows:
        rejected_attachments_by_source[row[0]].append(
            SourceAttachmentEvidence(
                evidence_id=row[1],
                attachment_id=row[2],
                filename=row[3],
                content_type=row[4],
                declared_size=int(row[5]),
                status=row[6],
                byte_size=int(row[7]) if row[7] is not None else None,
                sha256=row[8],
                omitted_count=int(row[9]),
            )
        )
    items = []
    for (
        seq,
        source_id,
        raw,
        source_at,
        captured_at,
        mode,
        confirmed,
        parsed,
        delivered_at,
        event_payload,
        event_status,
        event_bytes,
        read_started_at,
        read_at,
    ) in rows:
        source = RawMessage.model_validate_json(raw)
        decision = StockSignal.model_validate_json(parsed) if parsed else None
        source_event = _source_event_view(
            event_payload,
            _source_event_status(event_status or "missing"),
            int(event_bytes or 0),
            source.text,
            tuple(attachments_by_source[source_id]),
        )
        items.append(
            SourceActivity(
                sequence=seq,
                source_id=source_id,
                author_id=source.author_id,
                # The capture's sequence: the revision a manual correction is checked against.
                source_revision=seq,
                source_at=dt.datetime.fromisoformat(source_at),
                captured_at=dt.datetime.fromisoformat(captured_at),
                text=source.text,
                capture_status="historical"
                if mode == "historical"
                else "delivered"
                if confirmed
                else "pending",
                parse_status="complete"
                if decision
                else "pending"
                if mode == "live"
                else "not_applicable",
                delivery_status="delivered"
                if delivered_at
                else "pending"
                if parsed
                else "not_ready",
                decision=decision.decision if decision else None,
                parser_reason=decision.reason if decision else None,
                parser_profile=decision.parser_profile if decision else None,
                interpreted_by=decision.model if decision else None,
                instructions=decision.instructions if decision else (),
                stops=decision.stops if decision else (),
                suggested=decision.suggested if decision else (),
                reading=decision.reading if decision else None,
                guru_id=decision.guru if decision else None,
                profile_revision=decision.profile_revision if decision else None,
                source_event=source_event,
                destinations=(),
                read_started_at=_moment(read_started_at),
                read_at=_moment(read_at),
                delivered_at=_moment(delivered_at),
            )
        )
    return SourceActivityPage(
        items=tuple(items),
        rejected_items=tuple(
            RejectedSourceActivity(
                source_id=row[0],
                rejected_at=dt.datetime.fromisoformat(row[3]),
                reason=row[2],
                source_event=_source_event_view(
                    row[4],
                    _source_event_status(row[5] or "missing"),
                    int(row[6] or 0),
                    _rejected_fallback_text(row[1]),
                    tuple(rejected_attachments_by_source[row[0]]),
                ),
            )
            for row in rejected_rows
        ),
        next_before_seq=items[-1].sequence if source_ids is None and len(items) == limit else None,
    )


# Stored times keep their own offset, which shifts their text by at most this much from UTC.
_OFFSET_SLACK = dt.timedelta(hours=14)


def guru_posts(database: Path, *, since: dt.datetime) -> tuple[GuruPost, ...]:
    """Every read post a guru made from `since` on, oldest first."""
    if not database.exists():
        return ()
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
        if not _has_table(db, "source_captures") or not _has_table(db, "parser_inbox"):
            return ()
        # The text comparison only narrows the scan; each time is compared exactly below.
        rows = db.execute(
            "SELECT capture.id,capture.source_at,parser.result,parser.enqueued_at,"
            "parser.completed_at FROM source_captures capture "
            "JOIN parser_inbox parser ON parser.id=capture.id "
            "WHERE parser.result IS NOT NULL AND capture.source_at >= ? ORDER BY capture.seq",
            ((since - _OFFSET_SLACK).astimezone(dt.UTC).replace(tzinfo=None).isoformat(),),
        ).fetchall()
    posts = []
    for source_id, source_at, parsed, read_started_at, read_at in rows:
        posted = _moment(source_at)
        guru_id = StockSignal.model_validate_json(parsed).guru
        if posted is None or posted < since or guru_id is None:
            continue
        posts.append(
            GuruPost(
                source_id=source_id,
                guru_id=guru_id,
                source_at=posted,
                read_started_at=_moment(read_started_at),
                read_at=_moment(read_at),
            )
        )
    return tuple(posts)


def _rejected_fallback_text(serialized: str) -> str:
    try:
        payload = json.loads(serialized)
    except json.JSONDecodeError, TypeError:
        return ""
    if not isinstance(payload, dict):
        return ""
    text = payload.get("text")
    return text if isinstance(text, str) else ""


def _source_event_view(
    serialized: str | None,
    capture_status: Literal["complete", "oversize", "missing"],
    payload_bytes: int,
    fallback_text: str,
    attachments: tuple[SourceAttachmentEvidence, ...],
) -> SourceEventEvidence:
    payload: dict[str, object] = {}
    if serialized is not None:
        try:
            decoded = json.loads(serialized)
            if isinstance(decoded, dict):
                payload = decoded
        except json.JSONDecodeError, TypeError:
            pass
    embeds: list[SourceEmbedEvidence] = []
    raw_embeds = payload.get("embeds")
    if isinstance(raw_embeds, list):
        for raw_embed in raw_embeds:
            if not isinstance(raw_embed, dict):
                continue
            fields: list[SourceEmbedField] = []
            raw_fields = raw_embed.get("fields")
            if isinstance(raw_fields, list):
                for raw_field in raw_fields:
                    if not isinstance(raw_field, dict):
                        continue
                    fields.append(
                        SourceEmbedField(
                            name=str(raw_field.get("name") or ""),
                            value=str(raw_field.get("value") or ""),
                            inline=bool(raw_field.get("inline", False)),
                        )
                    )
            title, description = raw_embed.get("title"), raw_embed.get("description")
            embeds.append(
                SourceEmbedEvidence(
                    title=title if isinstance(title, str) else None,
                    description=description if isinstance(description, str) else None,
                    fields=tuple(fields),
                )
            )
    content = payload.get("content")
    raw_omitted = payload.get("attachments_omitted", 0)
    omitted = int(raw_omitted) if type(raw_omitted) is int and raw_omitted >= 0 else 0
    omitted = max(omitted, *(item.omitted_count for item in attachments), 0)
    event_type = payload.get("event_type")
    message_id = payload.get("message_id")
    channel_id = payload.get("channel_id")
    author_id = payload.get("author_id")
    timestamp = payload.get("timestamp")
    return SourceEventEvidence(
        event_type=event_type if isinstance(event_type, str) else "unknown",
        message_id=message_id if isinstance(message_id, str) else None,
        channel_id=channel_id if isinstance(channel_id, str) else None,
        author_id=author_id if isinstance(author_id, str) else None,
        timestamp=timestamp if isinstance(timestamp, str) else None,
        content=content if isinstance(content, str) else fallback_text,
        embeds=tuple(embeds),
        attachments=attachments,
        attachments_omitted=omitted,
        capture_status=capture_status,
        payload_bytes=payload_bytes,
    )


def _source_event_status(value: str) -> Literal["complete", "oversize", "missing"]:
    if value == "complete":
        return "complete"
    if value == "oversize":
        return "oversize"
    if value == "missing":
        return "missing"
    raise ValueError("Persisted source event has an invalid capture status")


def manual_source_evidence(database: Path, source_id: str) -> ManualSourceEvidence:
    """Read a complete live source and accepted review parse without mutating it."""
    if not database.exists():
        raise ManualRefusal("post_unavailable")
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
        row = db.execute(
            "SELECT capture.seq,capture.payload,capture.source_at,capture.mode,"
            "capture.confirmed,parser.result "
            "FROM source_captures capture LEFT JOIN parser_inbox parser ON parser.id=capture.id "
            "WHERE capture.id=?",
            (source_id,),
        ).fetchone()
    if row is None:
        raise ManualRefusal("post_unavailable")
    source_revision, raw, source_at, mode, confirmed, parsed = row
    if mode != "live" or not confirmed or parsed is None:
        raise ManualRefusal("post_unavailable")
    source = RawMessage.model_validate_json(raw)
    signal = StockSignal.model_validate_json(parsed)
    if source.identity != source_id or signal.text != source.text:
        raise ManualRefusal("post_unavailable")
    if signal.decision == "ignore":
        raise ManualRefusal("post_ignored")
    return ManualSourceEvidence(
        source_id=source_id,
        source_revision=source_revision,
        source_at=dt.datetime.fromisoformat(source_at),
        text=source.text,
        accepted_interpretation=signal,
    )


def historical_source_message(database: Path, source_id: str) -> RawMessage:
    """Read the exact captured historical payload without changing its timestamp or mode."""
    if not database.exists() or not 1 <= len(source_id) <= 256:
        raise ValueError("historical_source_unavailable")
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
        row = db.execute(
            "SELECT payload,mode FROM source_captures WHERE id=?", (source_id,)
        ).fetchone()
    if row is None or row[1] != "historical":
        raise ValueError("historical_source_unavailable")
    try:
        source = RawMessage.model_validate_json(row[0])
    except ValueError:
        raise ValueError("historical_source_unavailable") from None
    if source.identity != source_id:
        raise ValueError("historical_source_unavailable")
    return source


_decoded: dict[tuple[str, str], tuple[bytes, LedgerSnapshot]] = {}


def _decoded_snapshot(identity: tuple[str, str], raw: str) -> LedgerSnapshot:
    """A ledger row decoded once per content: every screen reads the same few accounts every few
    seconds, and decoding a busy account's row costs far more than reading it (the snapshot is
    frozen, so sharing it is safe). Only each account's latest is kept, known by its digest: a
    busy account's row is megabytes of text, and its decoded ledger several times that."""
    digest = hashlib.sha256(raw.encode()).digest()
    held = _decoded.get(identity)
    if held is None or held[0] != digest:
        _decoded[identity] = held = (digest, decode_ledger_snapshot(raw))
    return held[1]


def _retained_snapshot(db: sqlite3.Connection) -> LedgerSnapshot:
    revision = db.execute(
        "SELECT revision FROM copytrading_engine_schema_revisions WHERE component='execution'"
    ).fetchone()
    if revision != (EXECUTION_SCHEMA.revision,):
        raise RuntimeError("Unsupported retained execution schema revision")
    identity = db.execute(
        "SELECT environment,account_id FROM identity WHERE singleton=1"
    ).fetchone()
    row = db.execute("SELECT data FROM snapshot WHERE singleton=1").fetchone()
    if identity is None or row is None:
        raise RuntimeError("Retained account evidence is incomplete")
    snapshot = _decoded_snapshot(identity, row[0])
    if (snapshot.environment, snapshot.account_id) != identity:
        raise RuntimeError("Retained account identity mismatch")
    return snapshot


def retained_feed(path: Path, *, before_seq: int | None, limit: int) -> AccountFeedPage:
    """A retained account's feed, read without binding a broker or a writer."""
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        snapshot = _retained_snapshot(db)
        rows = feed_events(db, before_seq, limit)
    return account_feed(path.parent.name, snapshot, rows, limit)


def retained_fills(path: Path) -> tuple[LedgerSnapshot, tuple[JournalEvent, ...]]:
    """A retained account's ledger and, from the same read transaction, every journal event that
    changes what a lot holds by a sale or a fill, oldest first."""
    kinds = ",".join("?" * len(REPLAY_KINDS))
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("BEGIN")
        snapshot = _retained_snapshot(db)
        rows = db.execute(
            f"SELECT event FROM journal WHERE json_extract(event, '$.payload.kind') IN ({kinds}) "
            "ORDER BY id",
            REPLAY_KINDS,
        ).fetchall()
    return snapshot, tuple(JournalEvent.model_validate_json(raw) for (raw,) in rows)


def retained_account(
    path: Path, *, before_seq: int | None = None, limit: int = 50
) -> tuple[AccountOverview, LedgerSnapshot, AccountEventPage]:
    """Read retained evidence without binding another broker or account writer."""
    if not 1 <= limit <= 100 or (before_seq is not None and before_seq < 1):
        raise ValueError("Invalid account event page")
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        snapshot = _retained_snapshot(db)
        rows = db.execute(
            "SELECT id,event FROM journal WHERE (? IS NULL OR id < ?) ORDER BY id DESC LIMIT ?",
            (before_seq, before_seq, limit),
        ).fetchall()
        newest = db.execute("SELECT event FROM journal ORDER BY id DESC LIMIT 1").fetchone()
    overview = account_overview(
        snapshot,
        None,
        local_account_id=path.parent.name,
        active_configuration=False,
        readiness="inactive_evidence",
        balance=None,
        last_activity_at=JournalEvent.model_validate_json(newest[0]).at if newest else None,
    )
    events = event_page(
        path.parent.name,
        tuple((seq, JournalEvent.model_validate_json(raw)) for seq, raw in rows),
        limit,
    )
    return overview, snapshot, events


# How long a database must have been left alone before what was read from it is kept. SQLite writes
# a commit to its log, waits for the disk, and only then shows it to readers: a read in between
# finds the file changed but the old rows, and must not be remembered as the new ones.
_QUIET_NS = 10_000_000_000

type _Stamp = tuple[tuple[int, int, int] | None, ...]


def _quiet_stamp(path: Path) -> _Stamp | None:
    """What a database's file and the write-ahead log beside it look like, which every commit
    changes; None while a commit may still be landing."""
    stamps: list[tuple[int, int, int] | None] = []
    for file in (path, path.with_name(f"{path.name}-wal")):
        try:
            found = file.stat()
        except FileNotFoundError:
            found = None
        # An empty log holds nothing; opening a database to read it can leave one behind.
        if found is None or not found.st_size:
            stamps.append(None)
        elif time.time_ns() - found.st_mtime_ns < _QUIET_NS:
            return None
        else:
            stamps.append((found.st_ino, found.st_size, found.st_mtime_ns))
    return tuple(stamps)


@functools.lru_cache(maxsize=16)
def _as_of[T](_stamp: _Stamp, read: Callable[..., T], path: Path, **options: Hashable) -> T:
    return read(path, **options)


def _read_once[T](read: Callable[..., T], path: Path, **options: Hashable) -> T:
    """`read` of a database, from memory while the database stays as it was: the app asks for the
    same posts and accounts every two seconds, and they rarely change."""
    stamp = _quiet_stamp(path)
    return read(path, **options) if stamp is None else _as_of(stamp, read, path, **options)


def _message_events(path: Path, *, message_ids: frozenset[str]) -> tuple[JournalEvent, ...]:
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        return message_events(db, set(message_ids))


class SQLiteOperatorEvidence:
    """The OperatorEvidence port over read-only SQLite connections."""

    def source_page(
        self,
        database: Path,
        *,
        before_seq: int | None,
        limit: int,
        source_ids: tuple[str, ...] | None = None,
        channel: tuple[str, str] | None = None,
        channels: tuple[tuple[str, str], ...] | None = None,
    ) -> SourceActivityPage:
        return _read_once(
            source_page,
            database,
            before_seq=before_seq,
            limit=limit,
            source_ids=source_ids,
            channel=channel,
            channels=channels,
        )

    def guru_posts(self, database: Path, *, since: dt.datetime) -> tuple[GuruPost, ...]:
        return guru_posts(database, since=since)

    def retained_account(
        self, path: Path, *, before_seq: int | None = None, limit: int = 50
    ) -> tuple[AccountOverview, LedgerSnapshot, AccountEventPage]:
        return _read_once(retained_account, path, before_seq=before_seq, limit=limit)

    def retained_feed(self, path: Path, *, before_seq: int | None, limit: int) -> AccountFeedPage:
        return retained_feed(path, before_seq=before_seq, limit=limit)

    def retained_fills(self, path: Path) -> tuple[LedgerSnapshot, tuple[JournalEvent, ...]]:
        return retained_fills(path)

    def retained_message_events(
        self, path: Path, message_ids: set[str]
    ) -> tuple[JournalEvent, ...]:
        return _read_once(_message_events, path, message_ids=frozenset(message_ids))

    def manual_source_evidence(self, database: Path, source_id: str) -> ManualSourceEvidence:
        return manual_source_evidence(database, source_id)

    def record_owner_correction(
        self,
        database: Path,
        source_id: str,
        instructions: tuple[Instruction, ...],
        at: dt.datetime,
    ) -> None:
        record_owner_correction(database, source_id, instructions, at)

    def historical_source_message(self, database: Path, source_id: str) -> RawMessage:
        return historical_source_message(database, source_id)

    def delete_record(self, root: Path, account_id: str) -> str | None:
        return delete_record(root, account_id)
