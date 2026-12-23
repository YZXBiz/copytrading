"""The app's reads use the ledger in place, and are answered again only once something changed."""

import datetime as dt

from copytrading_engine.execution.adapters.sqlite_ledger import Store
from copytrading_engine.execution.application.ledger import TradingLedger
from copytrading_engine.execution.domain.signals import CopyConfig
from copytrading_engine.shared.signals import StockSignal

from .builders import NOW, destination_signal, event
from .fakes import FakeBroker
from .test_account_lifecycle import _open


async def test_a_cycle_and_the_apps_reads_never_copy_the_ledger(tmp_path, monkeypatch):
    """Each copy of a live ledger costs tens of milliseconds (77 ms for a 4 MB paper ledger), and
    the app asks for posts every two seconds: copying for each took a fifth of a CPU core, idle."""
    datetime_type = dt.datetime

    class FixedDateTime(datetime_type):
        @classmethod
        def now(cls, tz=None):
            fixed = cls(2026, 1, 5, 15, 0, tzinfo=dt.UTC)
            return fixed if tz is None else fixed.astimezone(tz)

    monkeypatch.setattr(dt, "datetime", FixedDateTime)
    copies = []
    copy = TradingLedger.snapshot
    monkeypatch.setattr(TradingLedger, "snapshot", lambda self: copies.append(1) or copy(self))
    owner = await _open(tmp_path, FakeBroker())
    try:
        await owner.recover_account(NOW)
        await owner.cycle(NOW, halted=False)
        await owner.account_status()
        await owner.operator_overview()
        await owner.destination_views({"discord:demo:1"})
        await owner.feed_page(None, 50)
        assert copies == []
    finally:
        await owner.close()


async def test_posts_are_searched_again_only_after_the_account_did_something(tmp_path, monkeypatch):
    searches = []
    search = Store.message_events
    monkeypatch.setattr(
        Store, "message_events", lambda self, ids: searches.append(1) or search(self, ids)
    )
    owner = await _open(tmp_path, FakeBroker())
    try:
        await owner.recover_account(NOW)
        posts = {"discord:demo:first", "discord:demo:second"}
        assert await owner.destination_views(posts) == {}
        assert await owner.destination_views(posts) == {}
        assert len(searches) == 1

        first = StockSignal.model_validate(event("first", timestamp=NOW))
        await owner.receive(destination_signal(first, account_id="paper"), NOW)
        queued = await owner.destination_views(posts)
        assert set(queued) == {"discord:demo:first"}

        # A step that leaves the ledger as it was (here new limits) still writes an event.
        await owner.update_config(CopyConfig(sources=("discord:demo",), max_order_usd="321"), NOW)
        await owner.destination_views(posts)
        assert len(searches) == 3
        assert set(await owner.destination_views({"discord:demo:second"})) == set()
    finally:
        await owner.close()
