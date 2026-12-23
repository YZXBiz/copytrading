"""Posts and accounts the app asks for again are read from disk again only when they changed."""

import datetime as dt
import os
import time

import pytest

from copytrading_engine.execution.adapters.sqlite_ledger import Store
from copytrading_engine.execution.domain.ledger_state import LedgerSnapshot
from copytrading_engine.parsing.sqlite import SQLiteExtractionStore
from copytrading_engine.shared.raw_message import RawMessage
from copytrading_engine.shared.signals import StockSignal
from copytrading_engine.sources.sqlite import SQLiteSourceStore
from copytrading_engine.trading.adapters import operator_queries
from copytrading_engine.trading.adapters.operator_queries import SQLiteOperatorEvidence

from ..execution.builders import NOW, engine_with_wide_limits, event, receive, save_snapshot
from ..execution.fakes import FakeBroker

POSTS = {"discord:demo:1"}


@pytest.fixture
def opened(monkeypatch):
    """Every time a database is opened to be read."""
    opened = []
    connect = operator_queries.sqlite3.connect
    monkeypatch.setattr(
        operator_queries.sqlite3,
        "connect",
        lambda *args, **options: opened.append(1) or connect(*args, **options),
    )
    return opened


def leave_alone(database, seconds=60):
    """Make the database look as if nothing was written to it for this long."""
    then = time.time_ns() - seconds * 1_000_000_000
    for file in (database, database.with_name(f"{database.name}-wal")):
        if file.exists():
            os.utime(file, ns=(then, then))


def test_an_unchanged_account_is_read_from_disk_once(tmp_path, opened):
    save_snapshot(tmp_path / "primary", LedgerSnapshot(account_id="paper-demo"))
    database = tmp_path / "primary" / "execution.sqlite3"
    leave_alone(database)
    evidence = SQLiteOperatorEvidence()
    first = evidence.retained_account(database), evidence.retained_message_events(database, POSTS)
    opened.clear()

    again = evidence.retained_account(database), evidence.retained_message_events(database, POSTS)

    assert again == first
    assert opened == []


def test_a_changed_account_is_read_again(tmp_path):
    database = tmp_path / "primary" / "execution.sqlite3"
    store = Store(database)
    try:
        store.bind_identity("paper-demo", "paper")
        engine = engine_with_wide_limits(store, FakeBroker())
        engine.bind(NOW)
        leave_alone(database, seconds=120)
        evidence = SQLiteOperatorEvidence()
        _, before, _ = evidence.retained_account(database)
        assert not before.messages
        assert evidence.retained_message_events(database, POSTS) == ()

        receive(engine, StockSignal.model_validate(event()), NOW)
        leave_alone(database)

        # The writer is still open, so the change is only in the write-ahead log.
        _, after, _ = evidence.retained_account(database)
        assert set(after.messages) == POSTS
        assert evidence.retained_message_events(database, POSTS)
    finally:
        store.close()


def test_an_answer_read_while_a_commit_may_be_landing_is_not_kept(tmp_path, opened):
    """The log changes before the commit shows: remembering that read would show the old account
    until its next change."""
    save_snapshot(tmp_path / "primary", LedgerSnapshot(account_id="paper-demo"))
    database = tmp_path / "primary" / "execution.sqlite3"
    leave_alone(database, seconds=1)
    evidence = SQLiteOperatorEvidence()
    evidence.retained_account(database)
    opened.clear()

    evidence.retained_account(database)

    assert opened == [1]


async def test_posts_are_read_from_disk_again_only_after_a_new_one(tmp_path, opened):
    def post(n: int) -> RawMessage:
        return RawMessage(
            schema_version=1,
            event_type="raw_message",
            source="discord",
            channel_id="demo",
            id=str(n),
            timestamp=dt.datetime(2026, 1, 5, 15, n, tzinfo=dt.UTC),
            text=f"Bought ABC at 2{n}",
        )

    database = tmp_path / "application.db"
    source = await SQLiteSourceStore.open(database)
    parser = await SQLiteExtractionStore.open(database)
    try:
        await source.add(post(1))
        leave_alone(database, seconds=120)
        evidence = SQLiteOperatorEvidence()
        first = evidence.source_page(database, before_seq=None, limit=50)
        opened.clear()
        assert evidence.source_page(database, before_seq=None, limit=50) == first
        assert opened == []

        await source.add(post(2))
        leave_alone(database)

        page = evidence.source_page(database, before_seq=None, limit=50)
        assert [item.text for item in page.items] == ["Bought ABC at 22", "Bought ABC at 21"]
    finally:
        await parser.close()
        await source.close()
