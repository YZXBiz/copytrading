"""Signing in to Discord catches up only once a large server is sending its posts."""

import asyncio
from types import SimpleNamespace

import pytest

from copytrading_engine.sources import session as session_module
from copytrading_engine.sources.session import DiscordSession


class Client:
    """Discord's client as the session uses it; `guild` is the server channel 7 is in."""

    def __init__(self, guild: object) -> None:
        self.callbacks = {}
        self.channel = SimpleNamespace(id=7, guild=guild)

    def event(self, callback):
        self.callbacks[callback.__name__] = callback

    def get_channel(self, channel_id: int):
        return self.channel

    def is_ready(self) -> bool:
        return True


@pytest.fixture
def caught_up(monkeypatch):
    """Set when the session reads its channels back."""
    reading = asyncio.Event()

    async def recover(*_, **__):
        reading.set()

    monkeypatch.setattr(session_module, "recover_recent_messages", recover)
    return reading


def signed_in(guild: object) -> tuple[DiscordSession, asyncio.Task[None]]:
    client = Client(guild)
    session = DiscordSession(client, {7}, object(), asyncio.Event(), report_failure=print)
    return session, asyncio.create_task(client.callbacks["on_ready"]())


async def test_the_catch_up_waits_until_the_servers_posts_are_asked_for(caught_up):
    subscribed = False
    session, ready = signed_in(SimpleNamespace(is_subscribed=lambda: subscribed))
    await asyncio.sleep(0.12)
    assert not caught_up.is_set()
    assert not session.ready

    subscribed = True
    await asyncio.wait_for(ready, 2)
    assert caught_up.is_set()
    assert session.ready


async def test_a_server_never_asked_for_does_not_keep_copying_from_starting(caught_up, monkeypatch):
    monkeypatch.setattr(session_module, "SUBSCRIPTION_WAIT_SECONDS", 0.1)
    session, ready = signed_in(SimpleNamespace(is_subscribed=lambda: False))
    await asyncio.wait_for(ready, 2)
    assert caught_up.is_set()
    assert session.ready


async def test_a_direct_message_has_no_server_to_wait_for(caught_up):
    session, ready = signed_in(None)
    await asyncio.wait_for(ready, 2)
    assert session.ready
