"""The app's words for the engine's codes, so the assistant reads and repeats what the owner sees.

`REASONS` mirrors the app's `Reason.swift`; `test_wording.py` keeps the two in step.
"""

import datetime as dt
from decimal import Decimal

REASONS = {
    "partial_symbol": "The ticker is not a whole word in the post",
    "lot_unavailable": "CopyTrading holds none of these shares",
    "preview_expired": "The price check ran out before you confirmed",
    "account_facts_changed": "The account changed since you reviewed the sale",
    "account_changed": "The account changed since you reviewed the sale",
    "plan_changed": "The order would be different now",
    "related_manual_action": "A sale of these shares is already under way",
    "market_facts_unavailable": "The broker could not be reached",
    "preview_unavailable": "The sale could not be checked",
    "account_disabled": "Copying into this account is off",
    "account_paused": "Buys are paused in this account",
    "account_blocked": "The broker blocked this account",
    "account_unavailable": "The account could not be reached",
    "outside_open_orders": "Cancel the orders open at Alpaca first",
    "broker_account_inactive": "Alpaca has not activated this account",
    "account_in_use": "Another CopyTrading on this Mac is copying into this account",
    "record_unreadable": "Its record on this Mac couldn't be read",
    "two_account_records": "This Mac has two records of its Alpaca account",
    "alpaca_account_shared": (
        "Another account in this setup uses keys for the same Alpaca account"
    ),
    "broker_keys_rejected": "Alpaca didn't accept the API keys",
    "broker_unreachable": "Alpaca couldn't be reached",
    "accounts_unavailable": "More than one account couldn't open",
    "storage_unavailable": "CopyTrading couldn't open its data on this Mac",
    "routing_state_unavailable": "CopyTrading couldn't read its saved gurus",
    "processing_unavailable": "Copying stopped unexpectedly",
    "activation_journal_unavailable": "CopyTrading couldn't record the start",
    "notification_unavailable": "Alerts couldn't be sent",
    "source_unavailable": "Discord could not be reached",
    "source_unauthorized": "Discord turned down the token",
    "account_risk_unavailable": "Risk could not be checked",
    "recovery_pending": "Still checking the account after a restart",
    "manual_resume_required": "This account waits for you to resume buys after the restart",
    "stale_during_recovery": "Too old by the time the account's restart checks finished",
    "stale_waiting_for_resume": (
        "Waited for you to resume buys after the restart, and got too old"
    ),
    "outside_session": "The market was closed",
    "overnight_halted": "Overnight trading was halted",
    "overnight_not_supported": "Overnight trading is not supported",
    "quote_unavailable": "No price quote was available",
    "quote_stale": "The price quote was too old",
    "quote_above_limit": "The price moved above your limit",
    "total_exposure_cap": "Your total limit was reached",
    "symbol_exposure_cap": "Your per-stock limit was reached",
    "symbol_and_total_exposure_cap": "Your per-stock and total limits were reached",
    "daily_loss_cap": "Your daily loss limit was reached",
    "daily_entry_cap": "Your daily entry limit was reached",
    "insufficient_cash": "Not enough cash",
    "insufficient_owned_shares": "No shares left to sell",
    "below_minimum_budget": "The order was below the minimum size",
    "below_minimum_quantity": "The order was below one share",
    "below_minimum_order_size": "Less is left than the coin's smallest order",
    "exits_disabled": "Copying exits is off",
    "unsupported_asset": "The broker does not support this symbol",
    "crypto_paper_only": "Crypto is copied on paper accounts only, and this account is live",
    "invalid_price_tick": "The price was not a valid tick",
    "missing_or_ambiguous_lot": "You don't hold a copied buy at that price",
    "wait_pending_order": "Waiting for an earlier order",
    "external_open_order": "Another open order is in the way",
    "ownership_incident": "Holdings need your review",
    "position_mismatch": "Holdings differ from the broker",
    "duplicate": "A repeat of an earlier call",
    "stale": "Too old to copy: older than this account copies buys. A sell is always copied.",
    "provider_rejected": "The model service refused the request",
    "provider_key_rejected": "The model service didn't accept the API key",
    "provider_model_not_found": "The model service has no model by that name",
    "out_of_order": "Arrived out of order",
    "review_required": "Needs your review",
    "ignored": "Ignored",
    "halted": "Copying was halted",
    "session_changed": "The market session changed",
    "processing_stopped": "Copying is paused",
    "not_checked": "Not checked yet",
    "stale_signal": "Too old to copy",
    "future_signal": "The post's time was ahead of this Mac's clock",
    "attachments_require_human_review": "The post has a picture, so it waits for you",
    "decode_attempts_exhausted": "The model couldn't read it after three tries",
    "daily_model_request_budget_exhausted": "Not read: today's 2,000 model reads were used up",
    "source_profile_not_configured": "No guru is set up for this poster",
    "evidence_validation_failed": "The model's reading didn't match the post",
    "invalid_model_output": "The model's answer couldn't be read",
    "model_output_budget_exceeded": "The model's answer was too long",
    "provider_timeout": "The model service didn't answer in time",
    "provider_unavailable": "The model service couldn't be reached",
    "broker_rejected": "The broker rejected the order",
    "sells_from_holdings": "Sells from what the account holds",
    "unresolved_order_incident": "An earlier order needs your review",
    "unresolved_account_order": "An open order at the broker needs your review",
    "resume_blocked_outside_order": (
        "An order placed outside CopyTrading is still open. Let it fill or cancel it, then resume."
    ),
    "resume_blocked_account_inactive": "Alpaca says this account isn't active, so it can't buy.",
    "resume_blocked_order_unclear": (
        "An order's outcome is still unclear at Alpaca. Resume once it settles."
    ),
    "resume_blocked_unreadable": (
        "CopyTrading couldn't read this account's holdings just now. Try again in a moment."
    ),
    "incomplete_account_orders": "The broker's order list was incomplete",
    "plan_unavailable": "The order couldn't be planned",
    "conditional": "The guru would trade only if something happens",
    "suggestion": "The guru suggested it but didn't trade",
    "unclear": "The post's meaning wasn't clear",
    "chatter": "Just chat, nothing to trade",
    "price_range": "The guru gave a price range",
    "price_at_market": "The guru said to trade at the market price",
    "price_not_given": "The post gave no price",
    "approval_required": "You asked to approve every order for this account",
    "named_buy_not_held": "None of your buys is at the buy price the guru named",
    "bought_after_sell": "Every buy it would sell was posted after this sell",
    "already_selling": "Already selling these shares",
    "follow_stops_off": "Following the guru's stops is off",
    "stop_buy_not_filled": "The buy this stop protects did not fill",
    "stop_buy_not_held": "CopyTrading holds none of the buy this stop protects",
    "stop_buy_not_made": "The buy this stop protects was not made",
    "stop_not_for_coins": "Stops are not placed for coins",
    "stop_nothing_left": "Nothing was left to protect",
    "waiting_for_quote": "Waiting for a price to sell at",
    "sell_share_not_given": "The sell doesn't say how much",
    "stop_for_part": "The stop is for only part of the position",
    "batch_size_not_given": "The playbook doesn't say how big a batch is",
    "repeats_an_earlier_call": "The post repeats an earlier call of the guru's",
    "repeats_a_recent_call": "A re-post of a call already copied",
    "approved_by_owner": "You approved this call",
    "waiting_expired": "Too late to copy: its trading day is over",
    "account_ownership_pending": "An account you removed still holds what CopyTrading bought",
    "routing_change_pending": "Posts were still being read or sent",
}

# Outcomes the app shows with its own words rather than through Reason.
OUTCOMES = {
    "order_linked": "An order was placed",
    "pending": "Still being processed",
    "done": "Done",
}

# The line under a copying word: what it waits for, or a warning while it still copies.
COPYING_DETAILS = {
    "starting": "Starting",
    "pausing": "Pausing",
    "account_paused": "You paused new buys; sells still go through",
    "manual_resume_required": "Waiting for you to resume buys after a restart",
    "enabled_waiting_for_session": "Copies once the market opens",
    "enabled_coins_only": "Copying coins now; stocks once the market opens",
    "recovery_pending": "Checking the account after a restart",
    "reconciliation_unavailable": "The account couldn't be checked against Alpaca",
    "session_unavailable": "The market hours couldn't be read",
}

AFTER_RESTART = {
    "manual": "waits for you to resume buys",
    "automatic": "starts copying again on its own",
}

# Why the engine refused a tool, in words the assistant can pass on.
REFUSALS = {
    "access_off": "Agent access is off in Settings.",
    "locked": "CopyTrading is locked; the owner has to unlock it first.",
    "forbidden": "The assistant isn't allowed to do that.",
    "invalid_request": "That request wasn't valid.",
    "not_found": "Nothing by that name was found.",
    "unavailable": "The engine couldn't answer right now.",
    "busy": "Something else is running; try again in a moment.",
    "cooling_down": "That was asked moments ago; try again shortly.",
    "proposal_limit": "There is already a request waiting for the owner's approval.",
    "conflict": "Something changed meanwhile; try again.",
    "expired": "That has expired.",
    "rejected": "The owner rejected it.",
    "cancelled": "The owner cancelled this answer.",
}


def plain(code: str | None, table: dict[str, str] = REASONS) -> str | None:
    """The owner's words for a code; an unknown code reads as its words, never as snake_case."""
    if code is None:
        return None
    return table.get(code) or REASONS.get(code) or OUTCOMES.get(code) or code.replace("_", " ")


def money(value: Decimal | None) -> str | None:
    """Dollars with cents and a thousands separator, signed when negative."""
    if value is None:
        return None
    sign = "-" if value < 0 else ""
    return f"{sign}${abs(value):,.2f}"


def shares(value: Decimal) -> str:
    """A share count without trailing zeros."""
    return f"{value.normalize():f}"


def when(value: dt.datetime | None) -> str | None:
    """A moment in the owner's local time, the way the app shows it: "Oct 8, 7:54 AM"."""
    if value is None:
        return None
    local = value.astimezone()
    return f"{local:%b} {local.day}, {local:%-I:%M %p}"
