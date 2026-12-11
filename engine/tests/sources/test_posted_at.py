"""A forwarded post keeps the time the guru posted, so a batch posted hours late reads as late."""

import datetime as dt
from types import SimpleNamespace

import discord

from copytrading_engine.sources.source import envelope

ARRIVED = dt.datetime(2026, 12, 11, 6, 36, 49, tzinfo=dt.UTC)  # Dec 10 22:36 PT


def post(footer: str | None) -> SimpleNamespace:
    embed = discord.Embed(description="赵哥-股票 134.1加了6分之一常规仓nvda")
    if footer is not None:
        embed.set_footer(text=footer)
    return SimpleNamespace(
        id=1580835733302681673,
        content="@everyone",
        channel=SimpleNamespace(id=1517754775674949742),
        author=SimpleNamespace(id=1426229538722938880),
        created_at=ARRIVED,
        embeds=[embed],
        attachments=[],
    )


def test_a_late_forward_is_dated_by_its_beijing_footer():
    raw = envelope(post("📅 2026-12-11 06:04:00 (Beijing)"))
    assert raw.timestamp == dt.datetime(2026, 12, 10, 22, 4, tzinfo=dt.UTC)  # Dec 10 14:04 PT
    assert "Beijing" not in raw.text


def test_without_a_footer_stamp_the_post_is_dated_when_discord_got_it():
    assert envelope(post(None)).timestamp == ARRIVED
    assert envelope(post("📅 not a time (Beijing)")).timestamp == ARRIVED


def test_a_footer_stamp_later_than_discord_never_moves_the_post_forward():
    assert envelope(post("📅 2026-12-12 06:04:00 (Beijing)")).timestamp == ARRIVED
