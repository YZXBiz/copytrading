"""The assistant reads engine codes in the app's words, so the two tables must agree."""

import re
from decimal import Decimal
from pathlib import Path

from copytrading_engine.assistant.wording import REASONS, money, plain

REASONS_TS = Path(__file__).resolve().parents[3] / "desktop" / "src" / "lib" / "reasons.ts"


def app_reasons() -> dict[str, str]:
    source = REASONS_TS.read_text()
    block = source[source.index("const KNOWN") :]
    block = block[: block.index("\n}")]
    return dict(re.findall(r'^\s+([a-z_0-9]+): "((?:[^"\\]|\\.)*)",?$', block, re.MULTILINE))


def test_the_assistant_uses_the_apps_words_for_every_reason_both_know():
    app = app_reasons()
    shared = app.keys() & REASONS.keys()
    assert len(shared) > 100
    assert {code: REASONS[code] for code in shared} == {code: app[code] for code in shared}


def test_an_unknown_code_never_reads_as_snake_case():
    assert plain("some_new_code") == "some new code"
    assert plain(None) is None


def test_money_reads_as_dollars():
    assert money(Decimal("9428.2")) == "$9,428.20"
    assert money(Decimal("-96.28")) == "-$96.28"
