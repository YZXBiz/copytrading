"""Translate Discord objects without involving persistence or publication."""

import datetime as dt
import re
from urllib.parse import unquote, urlsplit
from zoneinfo import ZoneInfo

import discord
from pydantic import JsonValue, ValidationError

from copytrading_engine.shared.raw_message import RawMessage
from copytrading_engine.sources.application import AttachmentReference
from copytrading_engine.sources.attachments import discord_host
from copytrading_engine.sources.evidence import MAX_ATTACHMENTS_PER_MESSAGE

# A forwarding bot can post a batch hours late; its embed footer keeps the time the guru posted.
_POSTED_AT = re.compile(r"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \(Beijing\)")
_BEIJING = ZoneInfo("Asia/Shanghai")


def posted_at(message: discord.Message) -> dt.datetime:
    """When the guru posted: a forwarder's footer stamp when it is earlier than Discord's time."""
    for embed in message.embeds:
        match = _POSTED_AT.search(getattr(getattr(embed, "footer", None), "text", None) or "")
        if match:
            try:
                stamp = dt.datetime.strptime(match.group(1), "%Y-%m-%d %H:%M:%S")
            except ValueError:
                continue
            return min(stamp.replace(tzinfo=_BEIJING).astimezone(dt.UTC), message.created_at)
    return message.created_at


class InvalidSourceMessage(ValueError):
    def __init__(self, event: dict[str, JsonValue], reason: str) -> None:
        super().__init__(reason)
        self.event = event
        self.reason = reason


def envelope(message: discord.Message) -> RawMessage:
    parts = [message.content or ""]
    for embed in message.embeds:
        parts.extend([embed.title or "", embed.description or ""])
        for field in embed.fields:
            parts.extend([field.name or "", field.value or ""])
    event: dict[str, JsonValue] = {
        "schema_version": 1,
        "event_type": "raw_message",
        "source": "discord",
        "channel_id": str(message.channel.id),
        "author_id": str(message.author.id),
        "id": str(message.id),
        "timestamp": posted_at(message).isoformat(),
        "text": "\n".join(part for part in parts if part),
        "image_count": len(message.attachments),
    }
    try:
        return RawMessage.model_validate(event)
    except ValidationError:
        reason = "text_too_long" if len(str(event["text"])) > 10_000 else "invalid_raw_message"
        raise InvalidSourceMessage(event, reason) from None


def attachment_references(message: discord.Message) -> tuple[AttachmentReference, ...]:
    """Return bounded source-adapter attachment references; callers never persist URLs."""
    result = []
    for attachment in message.attachments:
        size = getattr(attachment, "size", 0)
        result.append(
            AttachmentReference(
                attachment_id=str(getattr(attachment, "id", "")),
                filename=str(getattr(attachment, "filename", "")),
                content_type=(
                    str(attachment.content_type)
                    if getattr(attachment, "content_type", None) is not None
                    else None
                ),
                declared_size=size if type(size) is int else -1,
                url=str(getattr(attachment, "url", "")),
            )
        )
    result.extend(_embed_pictures(message))
    return tuple(result)


def _embed_pictures(message: discord.Message) -> list[AttachmentReference]:
    """A relay can post a picture inside an embed instead of attaching it; keep it as evidence too.
    A link preview's thumbnail is the linked site's, so only an image embed's thumbnail counts."""
    result = []
    for index, embed in enumerate(message.embeds, start=1):
        kinds = ("image", "thumbnail") if getattr(embed, "type", None) == "image" else ("image",)
        for kind in kinds:
            url = _picture_url(getattr(embed, kind, None))
            if url is None:
                continue
            result.append(
                AttachmentReference(
                    attachment_id=f"embed-{index}-{kind}",
                    filename=_file_name(url),
                    content_type=None,
                    # Discord states no size for an embed picture; the download cap still holds.
                    declared_size=0,
                    url=url,
                )
            )
    return result


def _file_name(url: str) -> str:
    """Discord's proxy path ends in the whole original address, signed query and all; keep only
    that address's file name."""
    try:
        return urlsplit(unquote(urlsplit(url).path)).path.rsplit("/", 1)[-1] or "picture"
    except ValueError:
        return "picture"


def _on_discord(url: str) -> bool:
    """A malformed address is not Discord's. Raised from here, it lost the post and every later
    one: reading the channel back stopped at the same post."""
    try:
        return discord_host(urlsplit(url).hostname)
    except ValueError:
        return False


def _picture_url(picture: object) -> str | None:
    """The picture's Discord-hosted address: its own, else Discord's proxy copy. Any other address
    is kept so the capture records it as rejected rather than silently dropping the picture."""
    url, proxy = getattr(picture, "url", None), getattr(picture, "proxy_url", None)
    for candidate in (url, proxy):
        if isinstance(candidate, str) and _on_discord(candidate):
            return candidate
    return url if isinstance(url, str) and url else None


def adapter_event(message: discord.Message) -> dict[str, JsonValue]:
    """Capture the received Discord text/embed/attachment metadata before normalization."""
    references = attachment_references(message)
    embeds: list[JsonValue] = []
    for embed in message.embeds:
        fields: list[JsonValue] = [
            {
                "name": str(field.name or ""),
                "value": str(field.value or ""),
                "inline": bool(getattr(field, "inline", False)),
            }
            for field in embed.fields
        ]
        pictures: list[JsonValue] = [
            {
                "kind": kind,
                "width": getattr(picture, "width", None),
                "height": getattr(picture, "height", None),
            }
            for kind in ("image", "thumbnail", "video")
            if getattr(picture := getattr(embed, kind, None), "url", None)
        ]
        embeds.append(
            {
                "type": str(getattr(embed, "type", None) or "rich"),
                "title": str(embed.title) if embed.title is not None else None,
                "description": str(embed.description) if embed.description is not None else None,
                "fields": fields,
                "pictures": pictures,
            }
        )
    attachments: list[JsonValue] = [
        {
            "attachment_id": reference.attachment_id,
            "filename": reference.filename,
            "content_type": reference.content_type,
            "declared_size": reference.declared_size,
        }
        for reference in references[:MAX_ATTACHMENTS_PER_MESSAGE]
    ]
    return {
        "event_type": "discord_message",
        "message_id": str(message.id),
        "channel_id": str(message.channel.id),
        "author_id": str(message.author.id),
        "timestamp": message.created_at.isoformat(),
        "content": str(message.content or ""),
        "embeds": embeds,
        "attachments": attachments,
        "attachments_omitted": max(0, len(references) - MAX_ATTACHMENTS_PER_MESSAGE),
    }


def require_history_channel(channel: object) -> discord.abc.Messageable:
    if not isinstance(channel, discord.abc.Messageable):
        raise ValueError("Configured source channel does not support message history")
    return channel
