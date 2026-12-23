"""Trading state transitions; publish a new in-memory state only after durable commit."""

import datetime as dt
import hashlib
import logging
import unicodedata
from decimal import ROUND_DOWN, Decimal
from typing import Literal, TypedDict, Unpack

from copytrading_engine.execution.application.ports import ExecutionObserver, LedgerRepository
from copytrading_engine.execution.domain.events import (
    AccountControlChanged,
    AccountInventoried,
    CancelRequested,
    CashAnchorRecorded,
    CryptoFeeCounted,
    Exposure,
    JournalEvent,
    LateOrderIncidentCleared,
    LateOrderIncidentOpened,
    LateOrderIncidentReopened,
    LotSalePrepared,
    LotSalePreviewed,
    LotSaleRejected,
    ManualCommandPrepared,
    ManualCommandRejected,
    ManualCorrectionRecorded,
    ManualOrderPreviewed,
    ManualSaleRecorded,
    Message,
    MessageDone,
    OrderIntentReleased,
    OrderPrepared,
    OrderUpdate,
    OwnershipIncidentOpened,
    OwnershipResolved,
    SellWaiting,
    SendAborted,
    StopEnded,
    StopSet,
    SubmissionAborted,
    SubmissionUncertain,
    SubmitError,
    SubmitStarted,
)
from copytrading_engine.execution.domain.events import Skipped as SkippedEvent
from copytrading_engine.execution.domain.ledger_state import (
    CashAnchor,
    LedgerSnapshot,
    MessageRecord,
    MessageStatus,
)
from copytrading_engine.execution.domain.lifecycle import (
    AccountControl,
    AccountControlCommand,
    AccountControlConflict,
    AccountControlResult,
)
from copytrading_engine.execution.domain.lot_sales import LotSalePreview, LotSaleRecord
from copytrading_engine.execution.domain.manual_commands import (
    ManualCommandRecord,
    ManualCorrectionRecord,
    ManualOrderPreview,
    ManualRefusal,
)
from copytrading_engine.execution.domain.market import BrokerOrder, Position
from copytrading_engine.execution.domain.order_lifecycle import (
    OrderStatus,
    is_pending,
    map_broker_status,
    validate_transition,
)
from copytrading_engine.execution.domain.orders import (
    LIVE_AT_BROKER,
    CancelReason,
    OrderPlan,
    OrderRecord,
    OwnedLot,
    copy_client_id,
)
from copytrading_engine.execution.domain.ownership import (
    ExternalPosition,
    OwnershipIncident,
    OwnershipResolution,
    OwnershipResolutionRequest,
    allocate,
    sync_reason,
)
from copytrading_engine.execution.domain.positions import CRYPTO_FEE_CEILING, PositionAudit
from copytrading_engine.execution.domain.progress import (
    InstructionProgress,
    OrderLinked,
    Pending,
    SellWait,
    Skipped,
)
from copytrading_engine.execution.domain.recovery import (
    IncidentClearanceEvidence,
    LateOrderIncident,
    ManualSale,
    QuarantinedFill,
    ReleaseEvidence,
)
from copytrading_engine.execution.domain.sessions import trade_date
from copytrading_engine.execution.domain.sizing import DestinationSignal
from copytrading_engine.execution.domain.stops import StopRule, stop_client_id
from copytrading_engine.shared.signals import Instruction, StockSignal

ZERO = Decimal(0)
# Alpaca counts a coin to the billionth.
COIN_STEP = Decimal("0.000000001")
log = logging.getLogger(__name__)


def _post_words(text: str) -> str:
    """A post's text as the guru wrote it, whatever its width, case, or spacing."""
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def _repeats(
    instruction: Instruction,
    signal: StockSignal,
    earlier: MessageRecord,
    window_minutes: int | None,
    previous: tuple[MessageRecord, ...] = (),
) -> bool:
    """A guru re-posting a call is not a new call, while the guru's repeat check is on. A buy
    read the same way (stock, price, size) within the guru's window is the same buy; later it can
    be a real second buy at that price. A sell repeated the same trading day, naming the same lot,
    price, and size, is always the same sell: done twice it would sell the rest of the lot, as
    when a guru re-posts the day's calls in a recap. A post with the same words as the earlier one
    repeats its buy or sell of the stock however the model read it the second time. With the check
    off, every post is copied."""
    buying = instruction.action == "buy"
    if window_minutes is None or not any(
        instruction.same_call(other)
        or (
            other.symbol == instruction.symbol
            and (other.action == "buy") == buying
            and _post_words(signal.text) == _post_words(earlier.text)
        )
        for other in earlier.instructions
    ):
        return False
    at = signal.timestamp
    since = (at - earlier.timestamp).total_seconds()
    if since < 0:
        return False
    # A buy or sell of this stock the other way since then makes this a new call: the same sell
    # after a new buy sells that buy.
    if any(
        earlier.timestamp < other.timestamp <= at
        and any(
            i.symbol == instruction.symbol and (i.action == "buy") != buying
            for i in other.instructions
        )
        for other in previous
    ):
        return False
    if instruction.action == "buy":
        return since <= window_minutes * 60
    return trade_date(at) == trade_date(earlier.timestamp)


class _SnapshotChanges(TypedDict, total=False):
    account_id: str
    control: AccountControl
    messages: dict[str, MessageRecord]
    orders: dict[str, OrderRecord]
    lots: dict[str, OwnedLot]
    manual_sales: dict[str, ManualSale]
    release_evidence: dict[str, ReleaseEvidence]
    late_order_incidents: dict[str, LateOrderIncident]
    quarantined_fills: dict[str, QuarantinedFill]
    environment: Literal["paper", "live"]
    external_positions: dict[str, ExternalPosition]
    ownership_incidents: dict[str, OwnershipIncident]
    ownership_resolutions: dict[str, OwnershipResolution]
    manual_corrections: dict[str, ManualCorrectionRecord]
    manual_previews: dict[str, ManualOrderPreview]
    manual_commands: dict[str, ManualCommandRecord]
    lot_sale_previews: dict[str, LotSalePreview]
    lot_sales: dict[str, LotSaleRecord]
    stops: dict[str, StopRule]


# Why a late post's buy is skipped as soon as the post is received (ADR-0010).
LATE_SKIPS = frozenset({"stale", "out_of_order"})


class _MessageChanges(TypedDict, total=False):
    status: MessageStatus
    parts: tuple[InstructionProgress, ...]
    stop_parts: tuple[InstructionProgress, ...]
    cash_anchor: CashAnchor


class _OrderChanges(TypedDict, total=False):
    status: OrderStatus
    submit_started_at: dt.datetime
    raw_broker_status: str | None


def _priced(orders: dict[str, OrderRecord], key: str, lot: OwnedLot) -> OwnedLot:
    """The lot keyed by `key`, its average set from each of its buys' fill prices."""
    fills = {
        entry: order.filled_avg_price
        for entry in lot.entries(key)
        if (order := orders.get(entry)) is not None and order.filled_avg_price is not None
    }
    return lot.priced(fills)


class TradingLedger:
    """Own validated state, isolated from repository and caller-owned containers.

    Every transition validates the complete snapshot and commits it with a journal
    event before publishing it in memory. Failed persistence leaves state unchanged.
    """

    def __init__(self, repository: LedgerRepository, observer: ExecutionObserver) -> None:
        self._repository = repository
        loaded = LedgerSnapshot.model_validate(repository.load().model_dump())
        # A lot saved before its average followed only the shares still held is repriced here.
        self._snapshot = loaded.model_copy(
            update={
                "lots": {key: _priced(loaded.orders, key, lot) for key, lot in loaded.lots.items()}
            }
        )
        self._observer = observer

    @property
    def account_id(self) -> str | None:
        return self._snapshot.account_id

    def snapshot(self) -> LedgerSnapshot:
        """A detached copy, for state that leaves the owner thread. Containers must not expose a
        second mutable owner of the aggregate."""
        return self._snapshot.model_copy(deep=True)

    @property
    def state(self) -> LedgerSnapshot:
        """The published state, read in place on the owner thread: every transition publishes a
        new snapshot, so this one never changes underneath its reader. Never mutate it, and use
        `snapshot()` for anything that leaves the owner thread. A copy of the whole ledger costs
        tens of milliseconds, and a cycle reads it a dozen times."""
        return self._snapshot

    def orders(self) -> tuple[OrderRecord, ...]:
        return tuple(self._snapshot.orders.values())

    def lots(self) -> tuple[OwnedLot, ...]:
        return tuple(self._snapshot.lots.values())

    def message(self, key: str) -> MessageRecord:
        return self._snapshot.messages[key]

    def order(self, key: str) -> OrderRecord:
        return self._snapshot.orders[key]

    def queued(self) -> tuple[MessageRecord, ...]:
        return tuple(m for m in self._snapshot.messages.values() if m.status == "queued")

    def pending(self, symbol: str | None = None) -> tuple[OrderRecord, ...]:
        return tuple(
            o for o in self.orders() if o.pending and (symbol is None or o.symbol == symbol)
        )

    def owned(self, symbol: str) -> Decimal:
        return sum((lot.remaining_qty for lot in self.lots() if lot.symbol == symbol), ZERO)

    def expected_position(self, symbol: str) -> Decimal:
        return self._snapshot.expected_holdings.get(symbol, ZERO)

    def unresolved_ownership(self, symbol: str) -> tuple[OwnershipIncident, ...]:
        return tuple(
            incident
            for incident in self._snapshot.ownership_incidents.values()
            if incident.symbol == symbol and not incident.resolved
        )

    def exposure(self, symbol: str | None = None) -> Decimal:
        owned = sum(
            (
                lot.remaining_qty * lot.average_price
                for lot in self.lots()
                if symbol is None or lot.symbol == symbol
            ),
            ZERO,
        )
        reserved = sum(
            (
                (o.qty - o.filled_qty) * o.limit_price
                for o in self.pending(symbol)
                if o.side == "buy" and o.limit_price is not None
            ),
            ZERO,
        )
        return owned + reserved

    def _entry_lot(self, lots: dict[str, OwnedLot], key: str, order: OrderRecord) -> str:
        """The lot a buy's fills belong to: the one it opened or already joined; else the open
        lot it was planned to join; else the guru's open lot of the stock (ADR-0010); else its
        own."""
        for lot_key, lot in lots.items():
            if key in lot.entries(lot_key):
                return lot_key
        joined = lots.get(order.joins_lot or "")
        if joined is not None and joined.remaining_qty > 0 and joined.symbol == order.symbol:
            assert order.joins_lot is not None
            return order.joins_lot
        for lot_key, lot in lots.items():
            if lot.remaining_qty > 0 and (lot.source_key, lot.symbol) == (
                order.source_key,
                order.symbol,
            ):
                return lot_key
        return key

    def position_lots(self, source: str, symbol: str) -> tuple[tuple[str, OwnedLot], ...]:
        """The guru's open lots of a stock; one for a guru whose sells refer to the whole
        position."""
        return tuple(
            (key, lot)
            for key, lot in self._snapshot.lots.items()
            if lot.source_key == source and lot.symbol == symbol and lot.remaining_qty > 0
        )

    def _commit(self, state: LedgerSnapshot, event: JournalEvent) -> None:
        # Frozen models still contain mutable dictionaries. The port must not retain
        # an alias to the state we publish (including when save raises).
        self._repository.save(state.model_copy(deep=True), event)
        self._snapshot = state
        self._observer.event(event.payload.kind, event.payload.model_dump(mode="json"))
        log.info("%s %s", event.payload.kind, event.payload.model_dump(mode="json"))

    def record(self, event: JournalEvent) -> None:
        self._commit(self._snapshot, event)

    def account_control(
        self, command: AccountControlCommand, now: dt.datetime, *, local_account_id: str
    ) -> AccountControlResult:
        if command.account_id != local_account_id or self.account_id is None:
            raise ValueError("Account control identity mismatch")
        control = self._snapshot.control
        previous = control.commands.get(command.command_id)
        if previous is not None:
            if previous.command != command:
                raise AccountControlConflict("Account control command identity conflict")
            return previous
        permission = control.entry_permission
        preference = control.recovery_preference
        if command.action == "pause":
            permission = "paused"
        elif command.action == "resume":
            permission = "enabled"
        elif command.action == "restore_manual":
            permission = "disabled"
            preference = "manual"
        else:
            # Recovery is chosen in the setup now; a record keeps the commands it took earlier.
            raise ValueError("Recovery preference is set in the account's setup")
        result = AccountControlResult(
            command=command,
            applied_at=now,
            entry_permission=permission,
            recovery_preference=preference,
        )
        updated = AccountControl(
            entry_permission=permission,
            recovery_preference=preference,
            commands=control.commands | {command.command_id: result},
        )
        self._commit(
            self._replace(control=updated),
            JournalEvent(at=now, payload=AccountControlChanged(result=result)),
        )
        return result

    def skip_unpermitted_buys(self, now: dt.datetime, reason: str) -> None:
        for message in self.queued():
            for index, instruction in enumerate(message.instructions):
                if instruction.action == "buy" and isinstance(
                    self.message(message.key).parts[index], Pending
                ):
                    self.skip(message.key, index, reason, now)
            settled = self.message(message.key)
            if all(not isinstance(part, Pending) for part in (*settled.parts, *settled.stop_parts)):
                self.complete(message.key, now)

    def record_manual_sale(self, sale: ManualSale, actual_qty: Decimal | None = None) -> None:
        """Operator-only import of a verified broker fill; never submits an order."""
        existing = self._snapshot.manual_sales.get(sale.order.id)
        if existing is not None:
            if existing.model_dump(exclude={"recorded_at"}) != sale.model_dump(
                exclude={"recorded_at"}
            ):
                raise ValueError("Manual sale was already recorded with different evidence")
            return
        lot = self._snapshot.lots.get(sale.lot_id or "")
        if sale.lot_id is not None and (lot is None or lot.symbol != sale.order.symbol):
            raise ValueError("Manual sale does not match an owned lot")
        if self.pending(sale.order.symbol):
            raise ValueError("Reconcile pending copier orders before recording a manual sale")
        external = self._snapshot.external_positions.get(sale.order.symbol)
        ambiguous = sale.lot_id is None or (external is not None and external.qty > ZERO)
        if ambiguous:
            if actual_qty is None:
                raise ValueError("Manual sale requires fresh broker position evidence")
            if self.unresolved_ownership(sale.order.symbol):
                raise ValueError("Resolve existing symbol ownership before importing another sale")
            # A caller-supplied lot cannot choose the attribution of mixed holdings.
            if sale.lot_id is not None:
                raise ValueError("Mixed holdings require an unallocated manual sale")
            incident = OwnershipIncident(
                incident_id=sale.order.id,
                symbol=sale.order.symbol,
                expected_qty=self.expected_position(sale.order.symbol),
                actual_qty=actual_qty,
                observed_at=sale.recorded_at,
                cause="manual_sale",
            )
            state = self._replace(
                manual_sales=self._snapshot.manual_sales | {sale.order.id: sale},
                ownership_incidents=self._snapshot.ownership_incidents | {sale.order.id: incident},
            )
            previous_remaining_qty = None
            remaining_qty = None
        else:
            if lot is None or sale.order.filled_qty > lot.remaining_qty:
                raise ValueError("Manual sale exceeds remaining owned lot shares")
            updated = _priced(
                self._snapshot.orders, sale.lot_id, lot.reduced(sale.order.filled_qty)
            )
            state = self._replace(
                lots=self._snapshot.lots | {sale.lot_id: updated},
                manual_sales=self._snapshot.manual_sales | {sale.order.id: sale},
            )
            incident = None
            previous_remaining_qty = lot.remaining_qty
            remaining_qty = updated.remaining_qty
        self._commit(
            state,
            JournalEvent(
                at=sale.recorded_at,
                payload=ManualSaleRecorded(
                    sale=sale,
                    previous_remaining_qty=previous_remaining_qty,
                    remaining_qty=remaining_qty,
                    ownership_incident=incident,
                ),
            ),
        )

    def record_manual_correction(
        self, correction: ManualCorrectionRecord
    ) -> ManualCorrectionRecord:
        """Persist this account's copy of a shared immutable correction."""
        correction = ManualCorrectionRecord.model_validate(correction.model_dump())
        existing = self._snapshot.manual_corrections.get(correction.correction_id)
        if existing is not None:
            if existing != correction:
                raise ManualRefusal("identity_conflict")
            return existing
        message = self._snapshot.messages.get(correction.source_id)
        if message is None:
            raise ManualRefusal("call_not_received")
        if not message.waits_for_owner:
            raise ManualRefusal("call_not_waiting")
        if (
            message.timestamp != correction.source_at
            or message.text != correction.source_text
            or StockSignal.model_validate(
                {name: getattr(message, name) for name in StockSignal.model_fields}
            )
            != correction.accepted_interpretation
        ):
            raise ManualRefusal("call_changed")
        if any(
            value.source_id == correction.source_id and value.revision == correction.revision
            for value in self._snapshot.manual_corrections.values()
        ):
            raise ManualRefusal("correction_conflict")
        self._commit(
            self._replace(
                manual_corrections=self._snapshot.manual_corrections
                | {correction.correction_id: correction}
            ),
            JournalEvent(
                at=correction.recorded_at,
                payload=ManualCorrectionRecorded(correction=correction),
            ),
        )
        return correction

    def save_manual_preview(self, preview: ManualOrderPreview) -> ManualOrderPreview:
        """Save fresh preview evidence without touching the broker."""
        preview = ManualOrderPreview.model_validate(preview.model_dump())
        preview_id = preview.request.preview_id
        existing = self._snapshot.manual_previews.get(preview_id)
        if existing is not None:
            if existing.request != preview.request:
                raise ManualRefusal("identity_conflict")
            return existing
        if preview.broker_account_id != self.account_id:
            raise ManualRefusal("account_identity_changed")
        self._commit(
            self._replace(manual_previews=self._snapshot.manual_previews | {preview_id: preview}),
            JournalEvent(at=preview.created_at, payload=ManualOrderPreviewed(preview=preview)),
        )
        return preview

    def reject_manual_command(self, command: ManualCommandRecord) -> ManualCommandRecord:
        """Durably retain a blocked or stale confirmation under its stable ID."""
        command = ManualCommandRecord.model_validate(command.model_dump())
        previous = self._snapshot.manual_commands.get(command.request.command_id)
        if previous is not None:
            if previous != command:
                raise ManualRefusal("identity_conflict")
            return previous
        if command.state != "rejected":
            raise ValueError("Rejected command must not carry an order intent")
        self._validate_manual_command(command)
        self._commit(
            self._replace(
                manual_commands=self._snapshot.manual_commands
                | {command.request.command_id: command}
            ),
            JournalEvent(at=command.confirmed_at, payload=ManualCommandRejected(command=command)),
        )
        return command

    def prepare_manual_command(
        self, command: ManualCommandRecord, plan: OrderPlan
    ) -> tuple[ManualCommandRecord, OrderRecord]:
        """Atomically commit the manual command and its broker intent."""
        command = ManualCommandRecord.model_validate(command.model_dump())
        plan = OrderPlan.model_validate(plan.model_dump())
        previous = self._snapshot.manual_commands.get(command.request.command_id)
        if previous is not None:
            if previous != command:
                raise ManualRefusal("identity_conflict")
            if previous.client_id is None:
                raise ValueError("A rejected manual command cannot be prepared")
            return previous, self.order(previous.client_id)
        if command.state != "prepared" or command.client_id is None:
            raise ValueError("Prepared command requires a stable client order ID")
        self._validate_manual_command(command)
        preview = self._snapshot.manual_previews[command.request.preview_id]
        if preview.plan != plan or preview.plan is None:
            raise ValueError("Manual order plan differs from its saved preview")
        correction = self._snapshot.manual_corrections[command.correction_id]
        message = self.message(correction.source_id)
        if command.client_id in self._snapshot.orders:
            raise ValueError("Manual order intent identity already exists")
        if self.pending(plan.symbol):
            raise ManualRefusal("wait_pending_order")
        if plan.side == "buy" and self._snapshot.entry_halted:
            raise ManualRefusal("unresolved_order_incident")
        order = OrderRecord(
            **plan.model_dump(),
            client_id=command.client_id,
            message_id=correction.source_id,
            instruction_index=command.instruction_index,
            source_key=message.source_key,
            status=OrderStatus.PREPARED,
            filled_qty=ZERO,
            broker_id=None,
            created_at=command.confirmed_at,
            day=trade_date(command.confirmed_at),
        )
        self._commit(
            self._replace(
                orders=self._snapshot.orders | {order.client_id: order},
                manual_commands=self._snapshot.manual_commands
                | {command.request.command_id: command},
            ),
            JournalEvent(
                at=command.confirmed_at,
                payload=ManualCommandPrepared(command=command, plan=plan),
            ),
        )
        return command, order

    def save_lot_sale_preview(self, preview: LotSalePreview) -> LotSalePreview:
        """Save fresh lot sale evidence without touching the broker."""
        preview = LotSalePreview.model_validate(preview.model_dump())
        preview_id = preview.request.preview_id
        existing = self._snapshot.lot_sale_previews.get(preview_id)
        if existing is not None:
            if existing.request != preview.request:
                raise ValueError("Lot sale preview identity conflicts with another request")
            return existing
        if preview.broker_account_id != self.account_id:
            raise ValueError("Lot sale preview belongs to another broker account")
        self._commit(
            self._replace(
                lot_sale_previews=self._snapshot.lot_sale_previews | {preview_id: preview}
            ),
            JournalEvent(at=preview.created_at, payload=LotSalePreviewed(preview=preview)),
        )
        return preview

    def reject_lot_sale(self, sale: LotSaleRecord) -> LotSaleRecord:
        """Durably retain a blocked or stale confirmation under its stable ID."""
        sale = LotSaleRecord.model_validate(sale.model_dump())
        previous = self._snapshot.lot_sales.get(sale.request.command_id)
        if previous is not None:
            if previous != sale:
                raise ValueError("Lot sale identity conflicts with different content")
            return previous
        if sale.state != "rejected":
            raise ValueError("A rejected lot sale must not carry an order intent")
        self._commit(
            self._replace(lot_sales=self._snapshot.lot_sales | {sale.request.command_id: sale}),
            JournalEvent(at=sale.confirmed_at, payload=LotSaleRejected(sale=sale)),
        )
        return sale

    def prepare_lot_sale(
        self, sale: LotSaleRecord, plan: OrderPlan
    ) -> tuple[LotSaleRecord, OrderRecord]:
        """Atomically commit the owner's lot sale and its broker intent.

        The order is filed under the post that bought the lot, so Activity shows the sale
        beside the buy, and it names the lot so the fill comes out of exactly those shares.
        """
        sale = LotSaleRecord.model_validate(sale.model_dump())
        plan = OrderPlan.model_validate(plan.model_dump())
        previous = self._snapshot.lot_sales.get(sale.request.command_id)
        if previous is not None:
            if previous != sale:
                raise ValueError("Lot sale identity conflicts with different content")
            if previous.client_id is None:
                raise ValueError("A rejected lot sale cannot be prepared")
            return previous, self.order(previous.client_id)
        if sale.state != "prepared" or sale.client_id is None:
            raise ValueError("A prepared lot sale requires a stable client order ID")
        preview = self._snapshot.lot_sale_previews.get(sale.request.preview_id)
        if preview is None or preview.plan is None or preview.plan != plan:
            raise ValueError("Lot sale order plan differs from its saved preview")
        if preview.request.lot_id != sale.lot_id or plan.lot_id != sale.lot_id:
            raise ValueError("Lot sale does not name its previewed lot")
        lot = self._snapshot.lots.get(sale.lot_id)
        if lot is None or lot.symbol != plan.symbol or plan.qty > lot.remaining_qty:
            raise ValueError("Lot sale exceeds the shares left in its lot")
        buy = self._snapshot.orders.get(sale.lot_id)
        if buy is None:
            raise ValueError("Lot sale has no buy on record to file it under")
        if sale.client_id in self._snapshot.orders:
            raise ValueError("Lot sale intent identity already exists")
        if self.pending(plan.symbol):
            raise ValueError("A pending order already owns this symbol")
        order = OrderRecord(
            **plan.model_dump(),
            client_id=sale.client_id,
            message_id=buy.message_id,
            instruction_index=buy.instruction_index,
            source_key=lot.source_key,
            status=OrderStatus.PREPARED,
            filled_qty=ZERO,
            broker_id=None,
            created_at=sale.confirmed_at,
            day=trade_date(sale.confirmed_at),
        )
        self._commit(
            self._replace(
                orders=self._snapshot.orders | {order.client_id: order},
                lot_sales=self._snapshot.lot_sales | {sale.request.command_id: sale},
            ),
            JournalEvent(at=sale.confirmed_at, payload=LotSalePrepared(sale=sale, plan=plan)),
        )
        return sale, order

    def _validate_manual_command(self, command: ManualCommandRecord) -> None:
        # Requests name the account the app's way; ManualTradingApplication checks that name,
        # and this ledger only knows the broker's number for it.
        preview = self._snapshot.manual_previews.get(command.request.preview_id)
        correction = self._snapshot.manual_corrections.get(command.correction_id)
        if (
            preview is None
            or correction is None
            or command.request.account_id != preview.request.account_id
            or preview.request.correction_id != command.correction_id
            or preview.request.instruction_index != command.instruction_index
            or command.source_id != correction.source_id
        ):
            raise ValueError("Manual command does not match this account's saved preview")

    def _replace(self, **changes: Unpack[_SnapshotChanges]) -> LedgerSnapshot:
        return LedgerSnapshot.model_validate(self._snapshot.model_dump() | changes)

    def bind(
        self,
        account_id: str,
        now: dt.datetime,
        environment: Literal["paper", "live"] = "paper",
        positions: tuple[Position, ...] = (),
    ) -> None:
        if self.account_id and self.account_id != account_id:
            raise RuntimeError("This ledger belongs to a different broker account")
        if self.account_id and self._snapshot.environment is None:
            raise RuntimeError("Saved ledger is missing its broker environment")
        if self._snapshot.environment is not None and self._snapshot.environment != environment:
            raise RuntimeError("This ledger belongs to a different broker environment")
        if not self.account_id:
            inventory = {
                position.symbol: ExternalPosition(symbol=position.symbol, qty=position.qty)
                for position in positions
            }
            if len(inventory) != len(positions) or any(
                position.qty < ZERO for position in positions
            ):
                raise ValueError("Unsupported or duplicate initial broker positions")
            self._commit(
                self._replace(
                    account_id=account_id, environment=environment, external_positions=inventory
                ),
                JournalEvent(
                    at=now,
                    payload=AccountInventoried(
                        account_id=account_id, environment=environment, external_positions=inventory
                    ),
                ),
            )

    def open_ownership_incidents(
        self,
        audit: PositionAudit,
        now: dt.datetime,
        outside_orders: frozenset[str] = frozenset(),
        *,
        settle_before: dt.datetime | None = None,
    ) -> None:
        """Open a question for each stock whose broker count left what the ledger expects, and
        settle every earlier one whose count has held still since (ADR-0011). `outside_orders` are
        the stocks with an open broker order the app didn't place; those wait, since that order
        can still move the count. With `settle_before`, only questions opened before it settle.
        """
        # The audit predates what was just settled, so those stocks wait for the next one.
        settled = self._settle_incidents(
            audit, now, outside_orders, now if settle_before is None else min(now, settle_before)
        )
        for comparison in audit.positions:
            if (
                not comparison.mismatched
                or comparison.symbol in settled
                or self.unresolved_ownership(comparison.symbol)
            ):
                continue
            revision = sum(
                incident.symbol == comparison.symbol
                for incident in self._snapshot.ownership_incidents.values()
            )
            identity = (
                "position-"
                + hashlib.sha256(
                    f"{comparison.symbol}:{comparison.expected}:{comparison.actual}:{revision}".encode()
                ).hexdigest()[:32]
            )
            incident = OwnershipIncident(
                incident_id=identity,
                symbol=comparison.symbol,
                expected_qty=comparison.expected,
                actual_qty=comparison.actual,
                observed_at=now,
                cause="position_mismatch",
            )
            self._commit(
                self._replace(
                    ownership_incidents=self._snapshot.ownership_incidents | {identity: incident}
                ),
                JournalEvent(at=now, payload=OwnershipIncidentOpened(incident=incident)),
            )

    def _settle_incidents(
        self,
        audit: PositionAudit,
        now: dt.datetime,
        outside_orders: frozenset[str],
        opened_before: dt.datetime,
    ) -> set[str]:
        """Settle each open question from the broker's filled count, once that count has held
        still for a sync and no order in the stock is in flight (the app's own, an uncertain one,
        or one placed outside). Copied shares the broker still holds stay copied and the rest
        count as the owner's own; a broker count below the copied shares means copied shares were
        sold outside the app, oldest buys first, the way the app's own sells take them."""
        account_id = self.account_id
        settled: set[str] = set()
        if account_id is None:
            return settled
        compared = {comparison.symbol: comparison for comparison in audit.positions}
        for incident in tuple(self._snapshot.ownership_incidents.values()):
            if incident.resolved or opened_before <= incident.observed_at:
                continue
            symbol = incident.symbol
            if (
                symbol in outside_orders
                or self.pending(symbol)
                or any(
                    item.symbol == symbol and item.unresolved
                    for item in self._snapshot.late_order_incidents.values()
                )
            ):
                continue
            lots = self._lots_oldest_first(symbol)
            comparison = compared.get(symbol)
            broker_qty = comparison.actual if comparison is not None else Decimal(0)
            expected = comparison.expected if comparison is not None else broker_qty
            allocation = allocate(broker_qty, lots)
            reason = sync_reason(broker_qty, expected, sum((held for _, held in lots), Decimal(0)))
            self.resolve_ownership(
                OwnershipResolutionRequest(
                    resolution_id=f"synced-{incident.incident_id}",
                    incident_id=incident.incident_id,
                    account_id=account_id,
                    symbol=symbol,
                    actor="copytrading",
                    reason=reason,
                    broker_qty=broker_qty,
                    external_qty=allocation.external_qty,
                    lot_remaining=allocation.lot_remaining,
                ),
                now,
            )
            settled.add(symbol)
        return settled

    def _lots_oldest_first(self, symbol: str) -> list[tuple[str, Decimal]]:
        """A stock's copied lots and what each still holds, in the order their first buys were
        placed, which is the order an outside sale takes them in."""
        snapshot = self._snapshot
        lots = [(key, lot) for key, lot in snapshot.lots.items() if lot.symbol == symbol]

        def opened(item: tuple[str, object]) -> tuple[dt.datetime, str]:
            order = snapshot.orders.get(item[0])
            return (
                order.created_at if order is not None else dt.datetime.max.replace(tzinfo=dt.UTC),
                item[0],
            )

        return [(key, lot.remaining_qty) for key, lot in sorted(lots, key=opened)]

    def resolve_ownership(
        self, request: OwnershipResolutionRequest, checked_at: dt.datetime
    ) -> OwnershipResolution:
        request = OwnershipResolutionRequest.model_validate(request.model_dump())
        prior = self._snapshot.ownership_resolutions.get(request.resolution_id)
        if prior is not None:
            if prior.request != request:
                raise ValueError("Ownership resolution ID conflicts with different content")
            return prior
        if request.account_id != self.account_id:
            raise ValueError("Ownership resolution account identity mismatch")
        incident = self._snapshot.ownership_incidents.get(request.incident_id)
        if incident is None or incident.resolved or incident.symbol != request.symbol:
            raise ValueError("Unresolved symbol ownership incident is required")
        if checked_at <= incident.observed_at:
            raise ValueError("Ownership resolution requires newer broker evidence")
        if self.pending(request.symbol) or any(
            item.symbol == request.symbol and item.unresolved
            for item in self._snapshot.late_order_incidents.values()
        ):
            raise ValueError("Overlapping order uncertainty prevents ownership allocation")
        lot_ids = {key for key, lot in self._snapshot.lots.items() if lot.symbol == request.symbol}
        if set(request.lot_remaining) != lot_ids:
            raise ValueError("Ownership resolution must include every owned lot for the symbol")
        reductions = {}
        lots = self._snapshot.lots.copy()
        for key in lot_ids:
            before = lots[key]
            target = request.lot_remaining[key]
            if target > before.remaining_qty:
                raise ValueError("Ownership resolution cannot invent app-owned shares")
            reductions[key] = before.remaining_qty - target
            lots[key] = _priced(
                self._snapshot.orders, key, before.reduced(before.remaining_qty - target)
            )
        allocation_revision = 1 + max(
            (
                prior.allocation_revision
                for prior in self._snapshot.ownership_resolutions.values()
                if prior.request.symbol == request.symbol
            ),
            default=0,
        )
        resolution = OwnershipResolution(
            request=request,
            checked_at=checked_at,
            lot_reductions=reductions,
            allocation_revision=allocation_revision,
        )
        state = self._replace(
            lots=lots,
            external_positions=self._snapshot.external_positions
            | {
                request.symbol: ExternalPosition(
                    symbol=request.symbol,
                    qty=request.external_qty,
                    allocation_revision=allocation_revision,
                )
            },
            ownership_incidents=self._snapshot.ownership_incidents
            | {
                request.incident_id: incident.model_copy(
                    update={"resolved_by": request.resolution_id}
                )
            },
            ownership_resolutions=self._snapshot.ownership_resolutions
            | {request.resolution_id: resolution},
        )
        self._commit(
            state, JournalEvent(at=checked_at, payload=OwnershipResolved(resolution=resolution))
        )
        return resolution

    def receive(self, delivery: DestinationSignal, now: dt.datetime, max_age: int) -> None:
        signal, destination = delivery.signal, delivery.terms
        source_key = f"{signal.source}:{signal.channel_id}"
        key = f"{source_key}:{signal.id}"
        if key in self._snapshot.messages:
            prior = self._snapshot.messages[key]
            original = {name: getattr(prior, name) for name in StockSignal.model_fields}
            if StockSignal.model_validate(original) != signal:
                raise ValueError("Signal identity was reused with different content")
            if prior.destination != destination:
                raise ValueError("A received destination cannot change its accepted terms")
            return
        age = (now - signal.timestamp).total_seconds()
        if signal.decision == "trade":
            status: MessageStatus = "queued"
        elif signal.decision == "ignore":
            status = "ignored"
        else:
            status = "review_required"
        # Only buys can be too old: a post of nothing but buys is stale; a late post's sells are
        # still copied, and its buys are skipped as stale (ADR-0010).
        too_old = age < -5 or age > max_age
        # A stop is like a sell: never too old. A post of a buy and its stop is stale with the buy.
        buys_only = bool(signal.instructions) and all(
            i.action == "buy" for i in signal.instructions
        )
        if status == "queued" and too_old and buys_only:
            status = "stale"
        previous = tuple(m for m in self._snapshot.messages.values() if m.source_key == source_key)
        # A post older than one already received is out of order. Its buys are not copied; its
        # sells still are, and take only from buys posted before them (ADR-0010).
        out_of_order = status == "queued" and any(
            m.decision == "trade"
            and m.status not in {"stale", "out_of_order"}
            and signal.timestamp < m.timestamp
            for m in previous
        )
        if out_of_order and buys_only:
            status = "out_of_order"
        # A post wholly too late (stale, out of order) skips its buys too; none is left pending.
        late = status in {"queued", *LATE_SKIPS}
        parts = tuple(
            Skipped(reason="stale")
            if late and too_old and instruction.action == "buy"
            else Skipped(reason="out_of_order")
            if late and out_of_order and instruction.action == "buy"
            else Skipped(reason="duplicate")
            if status == "queued"
            and any(
                _repeats(instruction, signal, m, destination.repeat_window_minutes, previous)
                for m in previous
            )
            else Pending()
            for instruction in signal.instructions
        )
        # The stop of a post that was too late to buy is skipped with it; no buy is there to guard.
        stop_parts = tuple(
            Pending() if status == "queued" else Skipped(reason=status) for _ in signal.stops
        )
        message = MessageRecord.model_validate(
            signal.model_dump()
            | {
                "source_key": source_key,
                "parts": parts,
                "stop_parts": stop_parts,
                "status": status,
                "destination": destination,
            }
        )
        self._commit(
            self._replace(messages=self._snapshot.messages | {key: message}),
            JournalEvent(
                at=now,
                payload=Message(
                    message_id=key,
                    status=status,
                    parser_decision=signal.decision,
                    parser_reason=signal.reason,
                    parser_profile=signal.parser_profile,
                    instructions=signal.instructions,
                    destination=destination,
                    stops=signal.stops,
                ),
            ),
        )
        # A late post's buys skipped as too old or out of order are on its timeline like any other
        # skip, though the post's sells still go out.
        for part, progress in enumerate(parts):
            if isinstance(progress, Skipped) and progress.reason in LATE_SKIPS:
                self.record(
                    JournalEvent(
                        at=now,
                        payload=SkippedEvent(
                            message_id=key, part=part, reason=progress.reason, exposure=None
                        ),
                    )
                )

    def _message_state(self, key: str, **changes: Unpack[_MessageChanges]) -> LedgerSnapshot:
        message = MessageRecord.model_validate(self.message(key).model_dump() | changes)
        return self._replace(messages=self._snapshot.messages | {key: message})

    def anchor_cash(
        self, key: str, account_id: str, cash: Decimal, buying_power: Decimal, now: dt.datetime
    ) -> CashAnchor:
        """Commit the first broker observation before preparing any buy in this message."""
        message = self.message(key)
        if message.cash_anchor is not None:
            return message.cash_anchor
        if message.status != "queued" or account_id != self.account_id:
            raise RuntimeError("Cannot anchor funds for this message or account")
        anchor = CashAnchor(
            account_id=account_id,
            message_id=key,
            observed_at=now,
            # An account that owes its broker has nothing for this post to spend.
            cash=max(cash, ZERO),
            buying_power=max(buying_power, ZERO),
        )
        self._commit(
            self._message_state(key, cash_anchor=anchor),
            JournalEvent(at=now, payload=CashAnchorRecorded(anchor=anchor)),
        )
        return anchor

    def skip(
        self,
        key: str,
        part: int,
        reason: str,
        now: dt.datetime,
        *,
        exposure: tuple[Exposure, ...] | None = None,
        bought_at: dt.datetime | None = None,
    ) -> None:
        message = self.message(key)
        if message.status != "queued" or not isinstance(message.parts[part], Pending):
            raise RuntimeError("Instruction was already processed")
        parts = list(message.parts)
        parts[part] = Skipped(reason=reason, exposure=exposure or (), bought_at=bought_at)
        self._commit(
            self._message_state(key, parts=tuple(parts)),
            JournalEvent(
                at=now,
                payload=SkippedEvent(
                    message_id=key,
                    part=part,
                    reason=reason,
                    exposure=exposure,
                    bought_at=bought_at,
                ),
            ),
        )

    def skip_stop(self, key: str, index: int, reason: str, now: dt.datetime) -> None:
        """A stop the account does not place, and why (setting off, no buy to guard...)."""
        message = self.message(key)
        if message.status != "queued" or not isinstance(message.stop_parts[index], Pending):
            raise RuntimeError("Stop was already processed")
        parts = list(message.stop_parts)
        parts[index] = Skipped(reason=reason)
        self._commit(
            self._message_state(key, stop_parts=tuple(parts)),
            JournalEvent(
                at=now,
                payload=SkippedEvent(
                    message_id=key, part=index, reason=reason, exposure=None, stop=True
                ),
            ),
        )

    def set_stop(self, rule: StopRule, now: dt.datetime) -> None:
        """Follow a stop. A buy has one stop, so the buys it protects leave any older stop, which
        ends when none are left; a stop posted again at the same price is left as it is."""
        rules = dict(self._snapshot.stops)
        replaced = []
        for key, old in tuple(rules.items()):
            kept = tuple(entry for entry in old.entries if entry not in rule.entries)
            if kept == old.entries:
                continue
            replaced.append(key)
            if kept:
                rules[key] = old.model_copy(update={"entries": kept})
            else:
                del rules[key]
        rules[rule.key] = rule
        self._commit(
            self._replace(stops=rules),
            JournalEvent(
                at=now,
                payload=StopSet(message_id=rule.message_id, rule=rule, replaced=tuple(replaced)),
            ),
        )

    def end_stop(
        self, key: str, reason: Literal["nothing_left", "replaced"], now: dt.datetime
    ) -> None:
        """Stop following a stop. One whose first order was never placed is skipped."""
        rule = self._snapshot.stops[key]
        message = self.message(rule.message_id)
        index = rule.order_index - len(message.instructions)
        messages = self._snapshot.messages
        if message.status == "queued" and isinstance(message.stop_parts[index], Pending):
            parts = list(message.stop_parts)
            parts[index] = Skipped(reason="stop_nothing_left")
            messages = messages | {
                rule.message_id: MessageRecord.model_validate(
                    message.model_dump() | {"stop_parts": tuple(parts)}
                )
            }
        self._commit(
            self._replace(
                stops={k: v for k, v in self._snapshot.stops.items() if k != key},
                messages=messages,
            ),
            JournalEvent(
                at=now,
                payload=StopEnded(message_id=rule.message_id, rule_key=key, reason=reason),
            ),
        )

    def prepare_stop(
        self, plan: OrderPlan, rule: StopRule, attempt: int, now: dt.datetime
    ) -> OrderRecord:
        """Record the day order that places a stop. The stop's post links its first one."""
        message = self.message(rule.message_id)
        index = rule.order_index - len(message.instructions)
        client_id = stop_client_id(rule.key, attempt)
        if plan.type != "stop" or client_id in self._snapshot.orders:
            raise RuntimeError("Stop order intent already exists")
        order = OrderRecord(
            **plan.model_dump(),
            client_id=client_id,
            message_id=rule.message_id,
            instruction_index=rule.order_index,
            source_key=message.source_key,
            status=OrderStatus.PREPARED,
            filled_qty=ZERO,
            broker_id=None,
            created_at=now,
            day=trade_date(now),
            stop_rule=rule.key,
        )
        updated = message
        if isinstance(message.stop_parts[index], Pending):
            parts = list(message.stop_parts)
            parts[index] = OrderLinked(client_id=client_id)
            updated = MessageRecord.model_validate(message.model_dump() | {"stop_parts": parts})
        self._commit(
            self._replace(
                messages=self._snapshot.messages | {rule.message_id: updated},
                orders=self._snapshot.orders | {client_id: order},
            ),
            JournalEvent(
                at=now,
                payload=OrderPrepared(
                    client_id=client_id,
                    message_id=rule.message_id,
                    symbol=plan.symbol,
                    side=plan.side,
                    position_intent=plan.position_intent,
                    source_price=plan.source_price,
                    entry_price=plan.entry_price,
                    qty=plan.qty,
                    type=plan.type,
                    limit_price=None,
                    stop_price=plan.stop_price,
                    entry_tolerance_pct=plan.entry_tolerance_pct,
                    session=plan.session,
                ),
            ),
        )
        return order

    def sell_waiting(self, key: str, part: int, reason: SellWait, now: dt.datetime) -> None:
        """Note why a sell is still waiting to go out, once each time the reason changes."""
        message = self.message(key)
        waiting = Pending(waiting=reason)
        if message.status != "queued" or not isinstance(message.parts[part], Pending):
            raise RuntimeError("Instruction was already processed")
        if message.parts[part] == waiting:
            return
        parts = list(message.parts)
        parts[part] = waiting
        self._commit(
            self._message_state(key, parts=tuple(parts)),
            JournalEvent(at=now, payload=SellWaiting(message_id=key, part=part, reason=reason)),
        )

    def complete(self, key: str, now: dt.datetime) -> None:
        self._commit(
            self._message_state(key, status="done"),
            JournalEvent(at=now, payload=MessageDone(message_id=key)),
        )

    def prepare(self, plan: OrderPlan, key: str, part: int, now: dt.datetime) -> OrderRecord:
        message = self.message(key)
        if message.status != "queued" or not isinstance(message.parts[part], Pending):
            raise RuntimeError("Instruction was already processed")
        instruction = message.instructions[part]
        side = "buy" if instruction.action == "buy" else "sell"
        # A whole-position sell names no buy price; it sells from the lot its plan found.
        entry_price = (
            instruction.price
            if side == "buy"
            else instruction.entry_price
            if instruction.entry_price is not None
            else plan.entry_price
        )
        # A sell at the market has no guru's price; its plan carries the bid it was priced from.
        if (plan.symbol, plan.side, plan.entry_price) != (
            instruction.symbol,
            side,
            entry_price,
        ) or instruction.price not in (None, plan.source_price):
            raise RuntimeError("Order plan differs from its source instruction")
        if plan.side == "buy" and self._snapshot.entry_halted:
            raise RuntimeError("Unresolved late-order incidents halt new buy orders")
        # One open buy of a stock at a time, and never a sell of more than the open sells leave.
        pending = self.pending(plan.symbol)
        if plan.side == "buy" and any(order.side == "buy" for order in pending):
            raise RuntimeError("An open buy already owns this symbol")
        # A stop leaves its shares to a sell, which cancels it before it goes out (ADR-0015).
        if plan.side == "sell" and plan.qty > self.owned(plan.symbol) - sum(
            (
                order.qty - order.filled_qty
                for order in pending
                if order.side == "sell" and order.type != "stop"
            ),
            ZERO,
        ):
            raise RuntimeError("A sell cannot take shares an open sell is selling")
        # A sell aborted before it was sent goes out again under the next attempt's ID.
        attempt = 1
        while (
            earlier := self._snapshot.orders.get(copy_client_id(key, part, attempt))
        ) is not None:
            if earlier.status != OrderStatus.ABORTED_BEFORE_SUBMIT or earlier.side != "sell":
                raise RuntimeError("Order intent already exists")
            attempt += 1
        client_id = copy_client_id(key, part, attempt)
        order = OrderRecord(
            **plan.model_dump(),
            client_id=client_id,
            message_id=key,
            instruction_index=part,
            source_key=message.source_key,
            status=OrderStatus.PREPARED,
            filled_qty=ZERO,
            broker_id=None,
            created_at=now,
            day=trade_date(now),
        )
        parts = list(message.parts)
        parts[part] = OrderLinked(client_id=client_id)
        updated = MessageRecord.model_validate(message.model_dump() | {"parts": parts})
        state = self._replace(
            messages=self._snapshot.messages | {key: updated},
            orders=self._snapshot.orders | {client_id: order},
        )
        self._commit(
            state,
            JournalEvent(
                at=now,
                payload=OrderPrepared(
                    client_id=client_id,
                    message_id=key,
                    symbol=plan.symbol,
                    side=plan.side,
                    position_intent=plan.position_intent,
                    source_price=plan.source_price,
                    entry_price=plan.entry_price,
                    qty=plan.qty,
                    type=plan.type,
                    limit_price=plan.limit_price,
                    entry_tolerance_pct=plan.entry_tolerance_pct,
                    session=plan.session,
                ),
            ),
        )
        return order

    def cancel_requested(self, key: str, reason: CancelReason, now: dt.datetime) -> None:
        """Note that CopyTrading asked Alpaca to cancel the order, and why: the journal keeps the
        reason, and Activity reads it from there."""
        order = self.order(key)
        self._commit(
            self._snapshot,
            JournalEvent(
                at=now,
                payload=CancelRequested(client_id=key, message_id=order.message_id, reason=reason),
            ),
        )

    def _order_state(self, key: str, **changes: Unpack[_OrderChanges]) -> LedgerSnapshot:
        order = OrderRecord.model_validate(self.order(key).model_dump() | changes)
        return self._replace(orders=self._snapshot.orders | {key: order})

    def submitting(self, key: str, now: dt.datetime) -> None:
        order = self.order(key)
        if order.status != OrderStatus.PREPARED or order.submit_started_at is not None:
            raise RuntimeError("Only a never-submitted prepared intent can be submitted")
        self._commit(
            self._order_state(key, submit_started_at=now),
            JournalEvent(
                at=now,
                payload=SubmitStarted(
                    client_id=key,
                    message_id=order.message_id,
                    submit_started_at=now,
                ),
            ),
        )

    def abort_before_submit(self, key: str, reason: str, now: dt.datetime) -> None:
        order = self.order(key)
        if order.status != "prepared" or order.broker_id is not None or order.filled_qty:
            raise RuntimeError("Only an unsubmitted prepared order can be aborted")
        validate_transition(order.status, OrderStatus.ABORTED_BEFORE_SUBMIT)
        message = self._snapshot.messages.get(order.message_id)
        part = order.instruction_index
        stop_index = None if message is None else part - len(message.instructions)
        if (
            order.stop_rule is not None
            and message is not None
            and stop_index is not None
            and message.status == "queued"
            and message.stop_parts[stop_index] == OrderLinked(client_id=key)
        ):
            # A stop never placed waits again, and the account places it as it would any stop.
            parts = list(message.stop_parts)
            parts[stop_index] = Pending()
            aborted = OrderRecord.model_validate(
                order.model_dump() | {"status": OrderStatus.ABORTED_BEFORE_SUBMIT}
            )
            self._commit(
                self._replace(
                    orders=self._snapshot.orders | {key: aborted},
                    messages=self._snapshot.messages
                    | {
                        order.message_id: MessageRecord.model_validate(
                            message.model_dump() | {"stop_parts": tuple(parts)}
                        )
                    },
                ),
                JournalEvent(
                    at=now,
                    payload=SubmissionAborted(
                        client_id=key, message_id=order.message_id, reason=reason
                    ),
                ),
            )
            return
        if (
            order.side == "sell"
            and order.stop_rule is None
            and message is not None
            and message.status == "queued"
            and message.parts[part] == OrderLinked(client_id=key)
        ):
            # A copied sell is never lost (ADR-0010): its call waits again, in the same commit,
            # so a crash here can neither lose it nor send it twice.
            parts = list(message.parts)
            parts[part] = Pending()
            aborted = OrderRecord.model_validate(
                order.model_dump() | {"status": OrderStatus.ABORTED_BEFORE_SUBMIT}
            )
            self._commit(
                self._replace(
                    orders=self._snapshot.orders | {key: aborted},
                    messages=self._snapshot.messages
                    | {
                        order.message_id: MessageRecord.model_validate(
                            message.model_dump() | {"parts": tuple(parts)}
                        )
                    },
                ),
                JournalEvent(
                    at=now,
                    payload=SendAborted(
                        client_id=key, message_id=order.message_id, part=part, reason=reason
                    ),
                ),
            )
            return
        self._commit(
            self._order_state(key, status=OrderStatus.ABORTED_BEFORE_SUBMIT),
            JournalEvent(
                at=now,
                payload=SubmissionAborted(
                    client_id=key, message_id=order.message_id, reason=reason
                ),
            ),
        )

    def uncertain(self, key: str, now: dt.datetime) -> None:
        order = self.order(key)
        if order.status != OrderStatus.UNCERTAIN:
            validate_transition(order.status, OrderStatus.UNCERTAIN)
            self._commit(
                self._order_state(key, status=OrderStatus.UNCERTAIN),
                JournalEvent(
                    at=now,
                    payload=SubmissionUncertain(client_id=key, message_id=order.message_id),
                ),
            )

    def submission_failed(
        self, key: str, http_status: int | None, now: dt.datetime, reason: str | None = None
    ) -> None:
        status = (
            OrderStatus.REJECTED if http_status in {400, 401, 403, 422} else OrderStatus.UNCERTAIN
        )
        validate_transition(self.order(key).status, status)
        self._commit(
            self._order_state(key, status=status),
            JournalEvent(
                at=now,
                payload=SubmitError(
                    client_id=key,
                    message_id=self.order(key).message_id,
                    status=status,
                    http_status=http_status,
                    reason=reason,
                ),
            ),
        )

    def release_uncertain_intent(self, client_id: str, evidence: ReleaseEvidence) -> None:
        """Record an audited release without resubmitting the original instruction."""
        order = self.order(client_id)
        if order.status != OrderStatus.UNCERTAIN:
            raise ValueError("Only an uncertain order intent can be released")
        if order.filled_qty != ZERO or order.broker_id is not None:
            raise ValueError("An uncertain intent with saved broker activity cannot be released")
        if evidence.submission_state == "started":
            if order.submit_started_at is None:
                raise ValueError("Release evidence claims a submission marker that is absent")
            if evidence.checked_at < order.submit_started_at:
                raise ValueError("Release evidence must follow the attempted submission")
        elif order.submit_started_at is not None:
            raise ValueError("Release evidence says submission never started, but a marker exists")
        elif evidence.checked_at < order.created_at:
            raise ValueError("Release evidence must follow the prepared intent")
        if client_id in self._snapshot.release_evidence:
            raise ValueError("Order intent already has release evidence")
        if self.account_id is None or evidence.account_id != self.account_id:
            raise ValueError("Release evidence belongs to a different account")
        validate_transition(order.status, OrderStatus.RELEASED_UNSUBMITTED)
        released = OrderRecord.model_validate(
            order.model_dump() | {"status": OrderStatus.RELEASED_UNSUBMITTED}
        )
        state = self._replace(
            orders=self._snapshot.orders | {client_id: released},
            release_evidence=self._snapshot.release_evidence | {client_id: evidence},
        )
        self._commit(
            state,
            JournalEvent(
                at=evidence.checked_at,
                payload=OrderIntentReleased(
                    client_id=client_id,
                    message_id=order.message_id,
                    previous_status="uncertain",
                    status="released_unsubmitted",
                    evidence=evidence,
                    entry_halted=state.entry_halted,
                ),
            ),
        )

    def clear_late_order_incident(
        self, client_id: str, evidence: IncidentClearanceEvidence
    ) -> None:
        """Persist operator clearance after a matched position audit."""
        incident = self._snapshot.late_order_incidents.get(client_id)
        if incident is None:
            raise ValueError("No late-order incident exists for this client ID")
        if incident.cleared:
            raise ValueError("Late-order incident is already cleared")
        order = self.order(client_id)
        if is_pending(order.status):
            raise ValueError("Cannot clear a late-order incident while its order is pending")
        if any(is_pending(self.order(key).status) for key in incident.conflicting_order_ids):
            raise ValueError(
                "Cannot clear a late-order incident while a conflicting order is pending"
            )
        if self.account_id is None or evidence.account_id != self.account_id:
            raise ValueError("Clearance evidence belongs to a different account")
        if evidence.checked_at < incident.last_observed_at:
            raise ValueError("Clearance requires an audit after the latest broker observation")
        if evidence.symbol is not None and evidence.symbol != incident.symbol:
            raise ValueError("Clearance position evidence does not match the late order symbol")
        if evidence.expected_qty is not None and evidence.expected_qty != self.expected_position(
            incident.symbol
        ):
            raise ValueError("Clearance expected quantity does not match ledger quantity")
        cleared = incident.model_copy(
            update={
                "clearance_history": (*incident.clearance_history, evidence),
                "cleared": True,
            }
        )
        state = self._replace(
            late_order_incidents=self._snapshot.late_order_incidents | {client_id: cleared}
        )
        self._commit(
            state,
            JournalEvent(
                at=evidence.checked_at,
                payload=LateOrderIncidentCleared(
                    client_id=client_id,
                    message_id=order.message_id,
                    broker_id=incident.broker_id,
                    order_symbol=incident.symbol,
                    evidence=evidence,
                    entry_halted=state.entry_halted,
                ),
            ),
        )

    def apply_order(self, key: str, update: BrokerOrder, now: dt.datetime) -> None:
        order = self.order(key)
        if update.client_order_id != order.client_id:
            raise RuntimeError("Broker returned an order with a different client ID")
        if (update.symbol, update.side) != (order.symbol, order.side):
            raise RuntimeError("Broker order identity mismatch")
        if update.position_intent is not None and update.position_intent != order.position_intent:
            raise RuntimeError("Broker order position intent mismatch")
        if order.broker_id and update.id != order.broker_id:
            raise RuntimeError("Broker order identity changed")
        if update.qty != order.qty:
            raise RuntimeError("Broker order quantity mismatch")
        status = map_broker_status(update.status)
        validate_transition(order.status, status)
        delta = update.filled_qty - order.filled_qty
        if delta < 0:
            raise RuntimeError("Broker fill quantity is inconsistent with the saved order")
        lots = self._snapshot.lots
        quarantined_fills = self._snapshot.quarantined_fills
        previous_quarantine = quarantined_fills.get(key)
        related_incident_ids = tuple(
            sorted(
                incident_id
                for incident_id, incident in self._snapshot.late_order_incidents.items()
                if not incident.cleared
                and key in incident.conflicting_order_ids
                and order.lot_id is not None
                and self.order(incident_id).lot_id == order.lot_id
            )
        )
        if key in self._snapshot.release_evidence:
            related_incident_ids = tuple(sorted((*related_incident_ids, key)))
        if delta:
            average = update.filled_avg_price
            if average is None:
                raise RuntimeError("A fill requires its average price")
            if order.side == "buy":
                if order.limit_price is None:
                    raise RuntimeError("Buy order has no saved limit")
                if average > order.limit_price:
                    raise RuntimeError("Broker buy fill exceeds the saved limit")
                lot_key = self._entry_lot(lots, key, order)
                lot = lots.get(lot_key)
                entries = (*lot.entries(lot_key), key) if lot is not None else (key,)
                entries = tuple(dict.fromkeys(entries))
                filled = {entry: self.order(entry) for entry in entries if entry != key}
                # What the buys brought in; a coin's fee on this fill is counted later, from the
                # broker's holding (count_crypto_fee).
                total = (
                    sum((o.received_qty for o in filled.values()), ZERO)
                    + update.filled_qty
                    - order.fee_qty
                )
                entry_remaining = dict(lot.entry_remaining) if lot is not None else {}
                entry_prices = dict(lot.entry_prices) if lot is not None else {}
                entry_remaining[key] = entry_remaining.get(key, ZERO) + delta
                entry_prices[key] = order.entry_price
                # Priced from what each buy still holds, this fill at its own average.
                updated_lot = _priced(
                    self._snapshot.orders
                    | {key: order.model_copy(update={"filled_avg_price": average})},
                    lot_key,
                    OwnedLot(
                        symbol=order.symbol,
                        entry_price=lot.entry_price if lot is not None else order.entry_price,
                        source_key=order.source_key,
                        original_qty=total,
                        remaining_qty=(lot.remaining_qty if lot else ZERO) + delta,
                        average_price=average,
                        joined_entries=entries[1:],
                        entry_remaining=entry_remaining,
                        entry_prices=entry_prices,
                    ),
                )
                lots = lots | {lot_key: updated_lot}
            else:
                if order.lot_id is None:
                    raise RuntimeError("Sell order has no owned lot")
                lot = lots[order.lot_id]
                # A sell of named buys can take only what those buys hold; any more is set aside.
                held = (
                    lot.remaining_of(order.from_entries)
                    if order.from_entries
                    else lot.remaining_qty
                )
                applied_delta = min(delta, held)
                unapplied_delta = delta - applied_delta
                if unapplied_delta and not related_incident_ids:
                    raise RuntimeError("Sell fill exceeds the copier's owned lot")
                if applied_delta:
                    # Taken from the buys the sell named, in proportion to what each has left.
                    lots = lots | {
                        order.lot_id: _priced(
                            self._snapshot.orders,
                            order.lot_id,
                            lot.reduced(applied_delta, order.from_entries or None),
                        )
                    }
                if previous_quarantine is not None or unapplied_delta:
                    incident_client_ids = tuple(
                        sorted(
                            set(
                                previous_quarantine.incident_client_ids
                                if previous_quarantine is not None
                                else ()
                            )
                            | set(related_incident_ids)
                        )
                    )
                    quarantined_fills = quarantined_fills | {
                        key: QuarantinedFill(
                            client_id=key,
                            broker_id=update.id,
                            lot_id=order.lot_id,
                            symbol=order.symbol,
                            observed_filled_qty=update.filled_qty,
                            applied_filled_qty=(
                                previous_quarantine.applied_filled_qty
                                if previous_quarantine is not None
                                else order.filled_qty
                            )
                            + applied_delta,
                            unapplied_qty=(
                                previous_quarantine.unapplied_qty
                                if previous_quarantine is not None
                                else ZERO
                            )
                            + unapplied_delta,
                            average_price=average,
                            first_observed_at=(
                                previous_quarantine.first_observed_at
                                if previous_quarantine is not None
                                else now
                            ),
                            last_observed_at=now,
                            incident_client_ids=incident_client_ids,
                        )
                    }
        status_changed = order.status != status
        raw_status_changed = order.raw_broker_status != update.status
        order_changed = (
            delta or status_changed or raw_status_changed or order.broker_id != update.id
        )
        if order_changed:
            if previous_quarantine is not None and not delta:
                average = update.filled_avg_price
                if average is None:
                    raise RuntimeError("A quarantined fill requires its average price")
                quarantined_fills = quarantined_fills | {
                    key: previous_quarantine.model_copy(
                        update={"average_price": average, "last_observed_at": now}
                    )
                }
            updated_order = OrderRecord.model_validate(
                order.model_dump()
                | {
                    "status": status,
                    "filled_qty": update.filled_qty,
                    "broker_id": update.id,
                    "raw_broker_status": update.status,
                    "filled_avg_price": update.filled_avg_price or order.filled_avg_price,
                    # The order's timeout runs from when Alpaca first had it live on the market.
                    "accepted_at": order.accepted_at or (now if status in LIVE_AT_BROKER else None),
                }
            )
            incidents = self._snapshot.late_order_incidents
            previous_incident = incidents.get(key)
            newly_observed_late = (
                order.status == OrderStatus.RELEASED_UNSUBMITTED
                and key in self._snapshot.release_evidence
            )
            reopened = bool(previous_incident and previous_incident.cleared)
            if newly_observed_late:
                conflicting_order_ids = tuple(
                    sorted(
                        candidate.client_id
                        for candidate in self._snapshot.orders.values()
                        if candidate.client_id != key
                        and candidate.side == "sell"
                        and candidate.lot_id == order.lot_id
                        and candidate.created_at <= now
                        and (candidate.pending or candidate.filled_qty > ZERO)
                    )
                )
                incidents = incidents | {
                    key: LateOrderIncident(
                        client_id=key,
                        broker_id=update.id,
                        symbol=update.symbol,
                        side=update.side,
                        first_observed_at=now,
                        last_observed_at=now,
                        latest_status=status,
                        raw_broker_status=update.status,
                        latest_filled_qty=update.filled_qty,
                        conflicting_order_ids=conflicting_order_ids,
                    )
                }
                for conflicting_id in conflicting_order_ids:
                    conflicting_fill = quarantined_fills.get(conflicting_id)
                    if conflicting_fill is not None:
                        quarantined_fills = quarantined_fills | {
                            conflicting_id: conflicting_fill.model_copy(
                                update={
                                    "incident_client_ids": tuple(
                                        sorted(set(conflicting_fill.incident_client_ids) | {key})
                                    )
                                }
                            )
                        }
            elif previous_incident is not None:
                incidents = incidents | {
                    key: previous_incident.model_copy(
                        update={
                            "last_observed_at": now,
                            "latest_status": status,
                            "raw_broker_status": update.status,
                            "latest_filled_qty": update.filled_qty,
                            "cleared": False if reopened else previous_incident.cleared,
                        }
                    )
                }
            state = self._replace(
                orders=self._snapshot.orders | {key: updated_order},
                lots=lots,
                late_order_incidents=incidents,
                quarantined_fills=quarantined_fills,
            )
            quarantine = quarantined_fills.get(key)
            event_incident = incidents.get(key)
            if quarantine is not None:
                applied_fill_qty = quarantine.applied_filled_qty
                unapplied_fill_qty = quarantine.unapplied_qty
                incident_ids = quarantine.incident_client_ids
            elif event_incident is not None:
                applied_fill_qty = update.filled_qty
                unapplied_fill_qty = ZERO
                incident_ids = None
            else:
                applied_fill_qty = None
                unapplied_fill_qty = None
                incident_ids = None
            if newly_observed_late:
                if event_incident is None:
                    raise RuntimeError("New late-order incident was not persisted in state")
                payload = LateOrderIncidentOpened(
                    client_id=key,
                    message_id=order.message_id,
                    status=status,
                    raw_broker_status=update.status,
                    filled_qty=update.filled_qty,
                    filled_avg_price=update.filled_avg_price,
                    applied_fill_qty=applied_fill_qty,
                    unapplied_fill_qty=unapplied_fill_qty,
                    late_order_incident_ids=incident_ids,
                    entry_halted=state.entry_halted,
                    late_order_incident=event_incident,
                )
            elif reopened:
                if event_incident is None:
                    raise RuntimeError("Reopened late-order incident was not persisted in state")
                payload = LateOrderIncidentReopened(
                    client_id=key,
                    message_id=order.message_id,
                    status=status,
                    raw_broker_status=update.status,
                    filled_qty=update.filled_qty,
                    filled_avg_price=update.filled_avg_price,
                    applied_fill_qty=applied_fill_qty,
                    unapplied_fill_qty=unapplied_fill_qty,
                    late_order_incident_ids=incident_ids,
                    entry_halted=state.entry_halted,
                    late_order_incident=event_incident,
                )
            else:
                payload = OrderUpdate(
                    client_id=key,
                    message_id=order.message_id,
                    status=status,
                    raw_broker_status=update.status,
                    filled_qty=update.filled_qty,
                    filled_avg_price=update.filled_avg_price,
                    applied_fill_qty=applied_fill_qty,
                    unapplied_fill_qty=unapplied_fill_qty,
                    late_order_incident_ids=incident_ids,
                    entry_halted=state.entry_halted,
                    late_order_incident=event_incident,
                )
            self._commit(
                state,
                JournalEvent(at=now, payload=payload),
            )

    def count_crypto_fee(self, symbol: str, shortfall: Decimal, now: dt.datetime) -> bool:
        """Count Alpaca's fee on a coin's latest buys from its holding: `shortfall` is how far the
        holding, read while nothing of the coin was filling, is under its lots. Alpaca takes the
        fee in the coin bought and reports it only at the day's end (ADR-0014).

        Only a shortfall a fee can be, from none to `CRYPTO_FEE_CEILING` of what the buys filled,
        is counted; any other difference is the owner's, or a fill not yet in the holding, which
        the holdings check (ADR-0011) and the next sync settle. Returns whether it counted."""
        buys = sorted(
            (
                order
                for order in self._snapshot.orders.values()
                if order.symbol == symbol and order.unsettled_fee_qty
            ),
            key=lambda order: (order.created_at, order.client_id),
        )
        filled = sum((order.unsettled_fee_qty for order in buys), ZERO)
        if not buys or shortfall < 0 or shortfall > filled * CRYPTO_FEE_CEILING:
            return False
        # Each buy pays in proportion to what it filled; the rounding remainder is the oldest's.
        fees = {
            order.client_id: (shortfall * order.unsettled_fee_qty / filled).quantize(
                COIN_STEP, rounding=ROUND_DOWN
            )
            for order in buys
        }
        fees[buys[0].client_id] += shortfall - sum(fees.values(), ZERO)
        orders = dict(self._snapshot.orders)
        lots = dict(self._snapshot.lots)
        for order in buys:
            fee = fees[order.client_id]
            orders[order.client_id] = OrderRecord.model_validate(
                order.model_dump()
                | {"fee_qty": order.fee_qty + fee, "fee_settled_qty": order.filled_qty}
            )
            if not fee:
                continue
            lot_key = next(key for key, lot in lots.items() if order.client_id in lot.entries(key))
            lot = lots[lot_key]
            # The coin never arrived: it leaves the buy that paid it, or, when that buy has been
            # sold down since, the lot's other buys, oldest first.
            remaining = dict(lot.entry_remaining)
            owed = fee
            for entry in (order.client_id, *(e for e in remaining if e != order.client_id)):
                taken = min(owed, remaining[entry])
                remaining[entry] -= taken
                owed -= taken
            if owed:
                raise RuntimeError("A coin's fee exceeds what its lot holds")
            lots[lot_key] = OwnedLot.model_validate(
                lot.model_dump()
                | {
                    "original_qty": lot.original_qty - fee,
                    "remaining_qty": lot.remaining_qty - fee,
                    "entry_remaining": remaining,
                }
            )
        self._commit(
            self._replace(orders=orders, lots=lots),
            JournalEvent(
                at=now,
                payload=CryptoFeeCounted(symbol=symbol, fees=fees, filled_qty=filled),
            ),
        )
        return True
