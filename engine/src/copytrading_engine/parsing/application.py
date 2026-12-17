"""Extraction use case, independent of model provider and message transport."""

import datetime as dt
from collections.abc import Sequence
from decimal import Decimal
from typing import Literal

from copytrading_engine.parsing.contracts import RawMessage as _RawMessage
from copytrading_engine.parsing.extraction import (
    PROMPT_VERSION,
    DecodeError,
    Decoder,
    GroundingError,
    check_reading,
    exit_basis,
    normalize,
    same_side,
)
from copytrading_engine.parsing.history import RecentCall
from copytrading_engine.parsing.routes import Route
from copytrading_engine.shared import reading as r
from copytrading_engine.shared.signals import (
    Evidence,
    Instruction,
    StockSignal,
    StopCall,
    same_fraction,
)


def outcome(
    event: _RawMessage,
    decision: Literal["trade", "ignore", "review"],
    reason: str,
    *,
    model: str,
    instructions: Sequence[Instruction] = (),
    evidence: Sequence[Evidence] = (),
    stops: Sequence[StopCall] = (),
    guru_id: str | None = None,
    profile_revision: str | None = None,
    reading: r.PostReading | None = None,
    suggested: Sequence[Instruction] = (),
) -> StockSignal:
    return StockSignal(
        reading=reading,
        suggested=tuple(suggested),
        source=event.source,
        channel_id=event.channel_id,
        author_id=event.author_id,
        id=event.id,
        timestamp=event.timestamp,
        text=event.text,
        parser_profile=PROMPT_VERSION,
        model=model,
        guru_id=guru_id,
        profile_revision=profile_revision,
        decision=decision,
        reason=reason,
        instructions=tuple(instructions),
        evidence=tuple(evidence),
        stops=tuple(stops),
    )


def without_model(event: _RawMessage, route: Route, model: str) -> StockSignal | None:
    """Settle an empty post before reserving a paid provider attempt."""
    text = normalize(event.text).strip()
    if not text:
        return outcome(
            event,
            "review",
            "no_text_to_decode",
            model=model,
            guru_id=route.guru_id,
            profile_revision=route.profile_revision,
        )
    return None


async def transform(
    event: _RawMessage,
    route: Route,
    decoder: Decoder,
    model: str,
    recent: tuple[RecentCall, ...] = (),
) -> StockSignal:
    local = without_model(event, route, model)
    if local is not None:
        return local
    text = normalize(event.text).strip()
    answer = await decoder.answer(text, route, recent)
    reading = answer.reading
    try:
        check_reading(reading, text, route)
    except GroundingError as exc:
        raise DecodeError(
            "evidence_validation_failed", retryable=False, issues=(exc.issue,)
        ) from None
    acted, repeat = _without_repeats(reading, route, recent, event.timestamp)
    stops: tuple[StopCall, ...] = ()
    if repeat is not None:
        decision, reason, calls = (
            repeat,
            ("repeats_a_recent_call" if repeat == "ignore" else "repeats_an_earlier_call"),
            (),
        )
    else:
        decision, reason, calls, stops = _act_on(acted, route.playbook)
    return outcome(
        event,
        decision,
        reason,
        model=answer.model or model,
        instructions=tuple(call for call, _ in calls),
        evidence=tuple(evidence for _, evidence in calls),
        stops=stops,
        guru_id=route.guru_id,
        profile_revision=route.profile_revision,
        reading=reading,
        suggested=suggested(reading, route.playbook) if decision == "review" else (),
    )


def _without_repeats(
    reading: r.PostReading,
    route: Route,
    recent: tuple[RecentCall, ...],
    at: dt.datetime,
) -> tuple[r.PostReading, Literal["ignore", "review"] | None]:
    """A call the reader says restates one of the guru's recent calls is not a new call while
    the guru's repeat window is on (ADR-0010): within the window it is dropped, and a post that
    only restates is ignored; a restatement after the window waits for the owner, who can tell a
    reminder from a second buy. With the window off, every call is a new call."""
    window = route.repeat_window_minutes
    if window is None or not isinstance(reading, r.TradeMade | r.Instruction):
        return reading, None
    by_ref = {call.ref: call for call in recent}
    kept: list[tuple[int, r.Call]] = []
    for index, call in enumerate(reading.calls):
        earlier = (
            None if isinstance(call, r.Stop) or call.repeats is None else by_ref.get(call.repeats)
        )
        # A sell is never a re-post of the buy it sells, whatever the reader says, and a call
        # after the guru traded the other side of that stock is a new call however it reads.
        if (
            earlier is None
            or isinstance(call, r.Stop)
            or not same_side(earlier, call)
            or not _same_terms(earlier, call)
            or _traded_since(earlier, call, recent)
        ):
            kept.append((index, call))
        elif (at - earlier.at).total_seconds() > window * 60:
            return reading, "review"
    # A stop beside a buy that was a re-post goes with it; the others keep their buy's new place.
    survivors = [
        (old, call)
        for old, call in kept
        if not (
            isinstance(call, r.Stop)
            and isinstance(call.protects, r.Alongside)
            and call.protects.call not in {index for index, _ in kept}
        )
    ]
    place = {old: new for new, (old, _) in enumerate(survivors)}
    calls = tuple(
        call.model_copy(update={"protects": r.Alongside(call=place[call.protects.call])})
        if isinstance(call, r.Stop) and isinstance(call.protects, r.Alongside)
        else call
        for _, call in survivors
    )
    if not calls:
        return reading, "ignore"
    return reading.model_copy(update={"calls": calls}), None


def _same_terms(earlier: RecentCall, call: r.Buy | r.Sell) -> bool:
    """A re-post states the earlier call's price and size again; "Closed SOFI" after "Sold half
    SOFI" at the same price is the rest of the position, a new call whatever the reader says, and
    so is "Sold all F 12.30" after "出掉12.41的f 12.30", which sold only the buy at 12.41, and
    "Bought $200 of F" after "Bought $100 of F" at the same price.
    Terms the post leaves out, or the earlier call doesn't record, don't count against it."""
    if isinstance(call.price, r.Exact) and earlier.price is not None:
        if call.price.value != earlier.price:
            return False
    if isinstance(call, r.Sell):
        lot = call.sell_from.buy_price if isinstance(call.sell_from, r.Lot) else None
        if lot != earlier.entry_price:
            return False
        match call.share:
            case r.All():
                return earlier.action == "close"
            case r.Fraction(value=value):
                return earlier.action == "reduce" and same_fraction(earlier.fraction, value)
            case _:
                return True
    if isinstance(call.size, r.Fraction):
        return same_fraction(earlier.fraction, call.size.value)
    if isinstance(call.size, r.Dollars):
        return earlier.usd_amount == call.size.value
    if isinstance(call.size, r.NotGiven):
        return earlier.fraction is None and earlier.usd_amount is None
    return True


def _traded_since(
    earlier: RecentCall, call: r.Buy | r.Sell, recent: tuple[RecentCall, ...]
) -> bool:
    """The guru bought or sold this stock the other way after `earlier`: a sell after a new buy,
    or a buy after a sell, is a new call even when it reads the same as the earlier one."""
    return any(
        other.symbol == earlier.symbol and other.at > earlier.at and not same_side(other, call)
        for other in recent
    )


class _Wait(Exception):
    """A call the engine cannot place as written; the post waits for the owner."""

    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)


def _act_on(
    reading: r.PostReading, playbook: str
) -> tuple[
    Literal["trade", "ignore", "review"],
    str,
    tuple[tuple[Instruction, Evidence], ...],
    tuple[StopCall, ...],
]:
    """Act or ask (ADR-0007): a trade made or an instruction with every call placeable trades;
    conditionals, suggestions, a range, a buy with no exact price, and a vague trim wait for the
    owner; commentary and chatter are ignored. A stop the guru posts rides with the trade."""
    match reading:
        case r.Commentary():
            return "ignore", reading.summary, (), ()
        case r.Chatter():
            return "ignore", "chatter", (), ()
        case r.Unclear():
            return "review", "unclear", (), ()
        case r.Conditional() | r.Suggestion():
            return "review", reading.kind, (), ()
        case r.TradeMade() | r.Instruction():
            try:
                if any(_for_a_part(call) for call in reading.calls):
                    raise _Wait("stop_for_part")
                calls = tuple(
                    _placeable(call, playbook)
                    for call in reading.calls
                    if not isinstance(call, r.Stop)
                )
            except _Wait as wait:
                return "review", wait.reason, (), ()
            return "trade", reading.summary, calls, _stops(reading.calls)


def _for_a_part(call: r.Call) -> bool:
    """A stop that sells only part of what it protects. The engine's stop covers every protected
    share, so placing this one would sell more than the guru said."""
    return isinstance(call, r.Stop) and isinstance(call.share, r.Fraction) and call.share.value < 1


def _stops(calls: tuple[r.Call, ...]) -> tuple[StopCall, ...]:
    """The stops among a post's calls, each beside the instruction its buy becomes: the buys and
    sells of a post become instructions in order, and the stops are kept apart from them."""
    instruction_at = {
        index: place
        for place, index in enumerate(
            index for index, call in enumerate(calls) if not isinstance(call, r.Stop)
        )
    }
    stops = []
    for call in calls:
        if not isinstance(call, r.Stop):
            continue
        protects = call.protects
        stops.append(
            StopCall(
                symbol=call.stock.ticker,
                stop_price=call.price.value,
                entry_price=protects.buy_price if isinstance(protects, r.Lot) else None,
                buy_part=(
                    instruction_at[protects.call] if isinstance(protects, r.Alongside) else None
                ),
                action_evidence=call.action_words,
                symbol_evidence=call.stock.words,
                price_evidence=call.price.words,
                entry_evidence=protects.words if isinstance(protects, r.Lot) else None,
            )
        )
    return tuple(stops)


def _placeable(call: r.Buy | r.Sell, playbook: str) -> tuple[Instruction, Evidence]:
    """The engine's call for a stated one, with the post's words behind each field. Raises
    _Wait when it cannot be placed without the owner."""
    instruction = _instruction(call, playbook, owner=False)
    if isinstance(call, r.Buy):
        fraction_words = call.size.words if isinstance(call.size, r.Fraction) else None
        usd_words = call.size.words if isinstance(call.size, r.Dollars) else None
        entry_words = None
    else:
        assert not isinstance(call.share, r.NotGiven)  # _instruction waits on it
        fraction_words = call.share.words
        usd_words = None
        entry_words = (
            call.sell_from.words
            if instruction.entry_price is not None and isinstance(call.sell_from, r.Lot)
            else None
        )
    evidence = Evidence(
        **instruction.model_dump(),
        action_evidence=call.action_words,
        symbol_evidence=call.stock.words,
        # A sell at the market has no price to cite (_instruction waits on any other price).
        price_evidence=call.price.words if isinstance(call.price, r.Exact) else None,
        entry_evidence=entry_words,
        fraction_evidence=fraction_words,
        usd_amount_evidence=usd_words,
    )
    return instruction, evidence


def suggested(reading: r.PostReading | None, playbook: str) -> tuple[Instruction, ...]:
    """What Copy places for a post that waits for the owner (ADR-0007, ADR-0010): each call the
    owner can copy as read, a range at its top and a batch at the full position, trimmed by the
    account's limits. A buy with no price, or a sell that states no share, has nothing to copy;
    the owner enters it or sells the lot from Accounts."""
    if not isinstance(reading, r.TradeMade | r.Instruction | r.Conditional | r.Suggestion):
        return ()
    calls = []
    for call in reading.calls:
        if isinstance(call, r.Stop):
            continue  # a stop is never copied by hand: it would sell at once (ADR-0015)
        try:
            calls.append(_instruction(call, playbook, owner=True))
        except _Wait:
            continue
    return tuple(calls)


def _instruction(call: r.Buy | r.Sell, playbook: str, *, owner: bool) -> Instruction:
    """One call as the engine places it (ADR-0007, ADR-0010). On its own (`owner=False`) the
    engine waits for the owner on a range and on a sell that states no share; when the owner
    copies, a range buys at its top. A sell with no price, or one at the market, sells at the
    market when placed ("sell wmt half"): the guru is getting out now, and the limit under the
    live bid bounds it. A buy needs the guru's price, which bounds what the copy pays. A buy with
    no size asks for the full position, and one whose size is a batch the playbook gives no share
    waits; a sell that names a buy price sells from the buys at that price, and one that names
    none from every buy; a share counts from what is left unless the post or the playbook says
    the original buy, which code decides (`exit_basis`)."""
    price: Decimal | None
    match call.price:
        case r.Exact(value=price):
            pass
        case r.Range(high=high) if owner:
            price = high
        case r.Range():
            raise _Wait("price_range")
        case r.AtMarket() | r.NotGiven() if isinstance(call, r.Sell):
            price = None
        case r.AtMarket():
            raise _Wait("price_at_market")
        case _:
            raise _Wait("price_not_given")
    if isinstance(call, r.Buy):
        # A batch the playbook gives no size waits like a vague trim: "the second batch" is a
        # share of a position, not the whole of one. The owner copying it chooses the size.
        if isinstance(call.size, r.Batch) and not owner:
            raise _Wait("batch_size_not_given")
        fraction = call.size.value if isinstance(call.size, r.Fraction) else None
        usd_amount = call.size.value if isinstance(call.size, r.Dollars) else None
        return Instruction(
            action="buy",
            symbol=call.stock.ticker,
            price=price,
            fraction=fraction,
            usd_amount=usd_amount,
        )
    if isinstance(call.share, r.NotGiven):
        raise _Wait("sell_share_not_given")
    share = Decimal(1) if isinstance(call.share, r.All) else call.share.value
    return Instruction(
        action="close" if share == 1 else "reduce",
        symbol=call.stock.ticker,
        price=price,
        entry_price=call.sell_from.buy_price if isinstance(call.sell_from, r.Lot) else None,
        fraction=share,
        exit_basis=(
            "original_position"
            if exit_basis(call, playbook) == "original"
            else "remaining_position"
        ),
    )
