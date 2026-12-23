"""An account that isn't copying is read from disk once, and again only when its record changes."""

from copytrading_engine.execution.adapters.sqlite_ledger import Store
from copytrading_engine.execution.domain.ledger_state import LedgerSnapshot
from copytrading_engine.shared.signals import StockSignal
from copytrading_engine.trading.adapters import operator_queries
from copytrading_engine.trading.adapters.operator_queries import SQLiteOperatorEvidence

from ..execution.builders import NOW, engine_with_wide_limits, event, receive, save_snapshot
from ..execution.fakes import FakeBroker


def test_an_unchanged_account_is_read_from_disk_once(tmp_path, monkeypatch):
    save_snapshot(tmp_path / "primary", LedgerSnapshot(account_id="paper-demo"))
    database = tmp_path / "primary" / "execution.sqlite3"
    opened = []
    connect = operator_queries.sqlite3.connect
    monkeypatch.setattr(
        operator_queries.sqlite3,
        "connect",
        lambda *args, **options: opened.append(1) or connect(*args, **options),
    )
    evidence = SQLiteOperatorEvidence()
    posts = {"discord:demo:1"}
    first = evidence.retained_account(database), evidence.retained_message_events(database, posts)
    opened.clear()

    again = evidence.retained_account(database), evidence.retained_message_events(database, posts)

    assert again == first
    assert opened == []


def test_a_changed_account_is_read_again(tmp_path):
    database = tmp_path / "primary" / "execution.sqlite3"
    store = Store(database)
    try:
        store.bind_identity("paper-demo", "paper")
        engine = engine_with_wide_limits(store, FakeBroker())
        engine.bind(NOW)
        evidence = SQLiteOperatorEvidence()
        posts = {"discord:demo:1"}
        _, before, _ = evidence.retained_account(database)
        assert not before.messages
        assert evidence.retained_message_events(database, posts) == ()

        receive(engine, StockSignal.model_validate(event()), NOW)

        # The writer is still open, so the change is only in the write-ahead log.
        _, after, _ = evidence.retained_account(database)
        assert set(after.messages) == posts
        assert evidence.retained_message_events(database, posts)
    finally:
        store.close()
