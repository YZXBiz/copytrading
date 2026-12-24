import { describe, expect, it } from "vitest"
import type { PostReading, SourceActivity } from "../../../shared/contract"
import { duration, fraction } from "./amounts"
import { callHeadline, callNote, headline, instructionPhrase, isLabelOnly, portion, readableEmbeds, readableText, readingText } from "./reading"

const post = (p: Partial<SourceActivity> = {}): SourceActivity => ({
  sequence: 1,
  source_at: "2026-11-03T17:00:00Z",
  text: "hello",
  decision: "trade",
  guru_id: "g",
  instructions: [],
  destinations: [],
  ...p,
})

const stock = { ticker: "WMT", words: "wmt" }

describe("amounts", () => {
  it("reads engine fractions and durations", () => {
    expect(fraction("0.1666666666666666666666666667")).toBe("1/6")
    expect(fraction("0.5")).toBe("1/2")
    expect(duration(45)).toBe("45 seconds")
    expect(duration(180)).toBe("3 minutes")
    expect(duration(7500)).toBe("2 h 5 min")
  })
})

describe("reading", () => {
  it("says a share the way the account page does", () => {
    expect([portion("0.5"), portion("0.1"), portion("0.2"), portion("0.375")]).toEqual(["half", "10%", "20%", "3/8"])
  })

  it("words a call: headline, size, and what it leaves out", () => {
    const buy = { action: "buy", action_words: "buy", stock, price: { kind: "exact", value: "110", words: "110" }, size: { kind: "fraction", value: "0.16666666666666666", words: "1/6" } } as const
    expect(callHeadline(buy)).toEqual({ title: "Buy WMT at $110", detail: "A sixth of a full position" })
    expect(callNote({ ...buy, size: { kind: "not_given" } })).toBe("no size given, so a full position")
    const sell = { action: "sell", action_words: "sell", stock, price: { kind: "at_market", words: "now" }, share: { kind: "fraction", value: "0.5", words: "half" }, sell_from: { kind: "lot", buy_price: "100", words: "100" } } as const
    expect(callHeadline(sell)).toEqual({ title: "Sell half of the WMT bought at $100", detail: "At the market price" })
    expect(callNote(sell)).toBeNull()
  })

  it("says what an instruction asks for", () => {
    expect(instructionPhrase({ action: "buy", symbol: "ABC", price: "12.34" })).toBe("Buy ABC at $12.34")
    expect(instructionPhrase({ action: "reduce", symbol: "ABC", price: "14", fraction: "0.5" })).toBe("Sell half of ABC at $14")
    expect(instructionPhrase({ action: "close", symbol: "ABC", price: null })).toBe("Sell all ABC at the market price")
    expect(headline(post({ instructions: [{ action: "buy", symbol: "A", price: "1" }, { action: "buy", symbol: "B", price: "2" }] }))).toBe("Buy A at $1 and 1 more")
  })

  it("explains a post with no instructions", () => {
    expect(headline(post({ decision: "ignore", reading: { kind: "chatter" } as PostReading }))).toBe("Just chat, nothing to trade")
    expect(headline(post({ decision: "review" }))).toBe("Needs your review")
    expect(headline(post({ decision: null }))).toBe("Reading the message…")
  })

  it("removes mass mentions and keeps line breaks in the full text, and folds them in a list preview", () => {
    const p = post({ text: "@everyone BUY\nPM  133.2 @here " })
    expect(readingText(p)).toBe("BUY\nPM  133.2")
    expect(readableText(p)).toBe("BUY PM 133.2")
  })

  it("drops the name a relay puts before a post, and nothing else", () => {
    // The engine sends a coded guru id; the name comes from the setup.
    const said = (text: string, name = "赵哥") => readingText(post({ text, guru_id: "guru-0a1b2c3d" }), name)
    expect(said("赵哥-股票：   139.2出一半")).toBe("139.2出一半")
    expect(said("赵哥-股票：")).toBe("赵哥-股票：")
    expect(said("SOXL-SOXS：139.2出一半")).toBe("SOXL-SOXS：139.2出一半")
    expect(said("赵哥 说: 139.2出一半")).toBe("赵哥 说: 139.2出一半")
    expect(said("赵哥-股票：139.2出一半", "")).toBe("赵哥-股票：139.2出一半")
    expect(said("Trader9: buy ABC", "Trader9")).toBe("buy ABC")
    expect(said("Trader9:30 buy ABC", "Trader9")).toBe("Trader9:30 buy ABC")
    expect(said("赵哥：139.2出一半")).toBe("139.2出一半")
    // A time, a stock, an order or another kind of trade after the name is part of the call.
    for (const kept of ["赵哥11:30出一半", "赵哥-SOXL：139.2出一半", "赵哥-出一半：139.2", "赵哥-期权：SOXL 45 出一半", "赵哥-加密：SOL 142 进", "赵哥们：139.2出一半"]) expect(said(kept)).toBe(kept)
  })

  it("treats a relay's name label as no words, so a picture post shows its picture", () => {
    expect(isLabelOnly("赵哥-股票：")).toBe(true)
    expect(isLabelOnly("buy now:")).toBe(false)
    expect(readableText(post({ text: "赵哥-股票：" }))).toBe("")
  })

  it("reads a post that is only one plain card as the guru's words, without the relay's label", () => {
    const card = (description: string, over = {}) => ({ title: null, description, url: null, author: null, footer: null, fields: [], ...over })
    const relayed = (embeds: unknown[], content = "@everyone") =>
      post({ text: "@everyone", source_event: { event_type: "m", message_id: null, channel_id: null, author_id: null, timestamp: null, content, embeds, attachments: [], attachments_omitted: 0, payload_bytes: 1, capture_status: "complete" } as never })
    const one = relayed([card("赵哥-股票：   139.2出一半134.5的nvda")])
    expect(readingText(one, "赵哥")).toBe("139.2出一半134.5的nvda")
    expect(readableText(one, "赵哥")).toBe("139.2出一半134.5的nvda")
    expect(readableEmbeds(one)).toEqual([])
    // A card that is only the label came with a picture: it is no words at all.
    expect(readableText(relayed([card("赵哥-股票：")]), "赵哥")).toBe("")
    // Words outside the card, a title or a second card: each is shown as it came.
    for (const more of [relayed([card("news")], "look"), relayed([card("news", { title: "Reuters" })]), relayed([card("a"), card("b")])]) expect(readableEmbeds(more).length).toBeGreaterThan(0)
  })

  it("keeps the captured content when the capture is complete, and the text otherwise", () => {
    const event = { event_type: "m", message_id: null, channel_id: null, author_id: null, timestamp: null, content: "full words", embeds: [], attachments: [], attachments_omitted: 0, payload_bytes: 1 }
    expect(readingText(post({ text: "short", source_event: { ...event, capture_status: "complete" } }))).toBe("full words")
    expect(readingText(post({ text: "short", source_event: { ...event, capture_status: "oversize" } }))).toBe("short")
  })
})
