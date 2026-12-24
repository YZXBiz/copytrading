import type { PostReading, ReadCall, ReadPrice, ReadShare, SourceActivity, SourceInstruction } from "../../../shared/contract"
import { dollars } from "@/lib/quantity"
import { codeWords } from "@/lib/reasons"
import { fraction, num } from "./amounts"

// How the reader read a post, in plain words (ReadAsText.swift, SourceActivity+Display.swift).

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A share as a person says it: "half", "a third", "a sixth"; a tenth is "10%", as the account page says it; else "3/8". */
export function portion(value: string): string {
  switch (fraction(value)) {
    case "1": return "all"
    case "1/2": return "half"
    case "1/3": return "a third"
    case "1/4": return "a quarter"
    case "1/6": return "a sixth"
    default: {
      const percent = Number((Number(value) * 100).toFixed(6))
      return Number.isInteger(percent) ? `${percent}%` : fraction(value)
    }
  }
}

const price = (p: ReadPrice): string => {
  switch (p.kind) {
    case "exact": return `at ${dollars(p.value)}`
    case "range": return `between ${dollars(p.low)} and ${dollars(p.high)}`
    case "at_market": return "at the market price"
    case "not_given": return "with no price given"
  }
}

const share = (s: ReadShare): string => (s.kind === "all" ? "all" : s.kind === "fraction" ? portion(s.value) : "some")

export const callsOf = (reading: PostReading): ReadCall[] => ("calls" in reading ? reading.calls : [])

/** A call as its headline and the phrase under it: "Buy WMT at $110" and "A sixth of a full position". */
export function callHeadline(call: ReadCall): { title: string; detail: string | null } {
  if (call.action === "buy") {
    const title = `Buy ${call.stock.ticker} ${price(call.price)}`
    switch (call.size.kind) {
      case "fraction": return { title, detail: capitalize(`${portion(call.size.value)} of a full position`) }
      case "batch": return { title, detail: `Batch ${call.size.number}` }
      case "dollars": return { title: `Buy ${dollars(call.size.value)} of ${call.stock.ticker} ${price(call.price)}`, detail: null }
      case "not_given": return { title, detail: null }
    }
  }
  if (call.action === "stop") {
    const protects = call.protects.kind === "lot" ? `the ${call.stock.ticker} bought at ${dollars(call.protects.buy_price)}` : call.protects.kind === "alongside" ? "the buy in this post" : `every ${call.stock.ticker} share CopyTrading holds`
    return { title: stopPhrase(call.stock.ticker, call.price.kind === "exact" ? call.price.value : null), detail: `Sells ${protects} if the price falls to it` }
  }
  const from = call.sell_from.kind === "lot" ? ` of the ${call.stock.ticker} bought at ${dollars(call.sell_from.buy_price)}` : ` of ${call.stock.ticker}`
  return { title: `Sell ${share(call.share)}${from}`, detail: capitalize(price(call.price)) }
}

/** "Stop TQQQ at $50.95": a stop the guru posted, the way a post that sets one is named everywhere. */
export const stopPhrase = (symbol: string, stopPrice: string | null): string => (stopPrice === null ? `Stop ${symbol}` : `Stop ${symbol} at ${dollars(stopPrice)}`)

/** What a call's sentence leaves implicit: a buy with no size buys a full position, a sell naming no buy sells from every buy. */
export function callNote(call: ReadCall): string | null {
  if (call.action === "stop") return null
  if (call.action === "buy") return call.size.kind === "not_given" ? "no size given, so a full position" : null
  return call.sell_from.kind === "lot" ? null : `across all your ${call.stock.ticker} buys`
}

export const isRepost = (call: ReadCall) => call.action !== "stop" && Boolean(call.repeats)

/** The sentence a post with no calls gets: the reader's own summary, or what kind of post it was. */
export function noCallLine(reading: PostReading): string {
  switch (reading.kind) {
    case "commentary": return reading.summary
    case "chatter": return "Just chat, nothing to trade"
    case "unclear": return "The reader couldn't tell what this post means."
    default: return reading.summary
  }
}

// ── What the post asked for, in one phrase ──

/** "Buy ABC at $12.34", "Sell half of ABC at $14", "Sell all ABC at the market price". */
export function instructionPhrase(i: SourceInstruction): string {
  const at = num(i.price) === null ? "the market price" : dollars(i.price)
  if (i.action === "buy") return `Buy ${i.symbol} at ${at}`
  if (i.action === "close") return `Sell all ${i.symbol} at ${at}`
  return `Sell ${i.fraction ? portion(i.fraction) : "some"} of ${i.symbol} at ${at}`
}

// Only a topic that says "stock" goes with the name: options, crypto, a ticker or an order is part of what was said.
const RELAY_LABEL = /^(?:[-－—](?:股票|美股|正股|stocks?))?[：:]/i

const withoutMentions = (text: string) => text.replaceAll("@everyone", "").replaceAll("@here", "").trim()

/** The words of a post that is nothing but one plain card: many relays put what the guru said in one, with only a mention outside it. */
function cardWords(post: SourceActivity): string | null {
  const event = post.source_event
  if (event?.capture_status !== "complete" || withoutMentions(event.content) || event.embeds.length !== 1) return null
  const [card] = event.embeds
  return card && !hasText(card.title) && card.fields.length === 0 && hasText(card.description) ? card.description : null
}

/** The post's own words with only mass mentions and outer whitespace removed; line breaks stay. `guru` is the name shown for who said it. */
export function readingText(post: SourceActivity, guru = ""): string {
  const event = post.source_event
  const text = withoutMentions(cardWords(post) ?? (event?.capture_status === "complete" ? event.content : post.text))
  // A relay puts the guru's name before every post it passes on ("赵哥-股票：   139.2出一半"): who said it is already on the page.
  // A name ending in a figure may be the start of a time ("Trader9:30 buy").
  const label = guru && text.startsWith(guru) && !/^\d[：:]\d/.test(text.slice(guru.length - 1)) ? RELAY_LABEL.exec(text.slice(guru.length)) : null
  return (label && text.slice(guru.length + label[0].length).trim()) || text
}

/** A relay's name label with nothing after it, such as "赵哥-股票：": one short word ending in a colon. */
export function isLabelOnly(text: string): boolean {
  const last = text.slice(-1)
  if (last !== ":" && last !== "：") return false
  const label = text.slice(0, -1)
  return label.length > 0 && [...label].length <= 24 && !/\s/.test(label)
}

const hasText = (text: string | null | undefined): text is string => Boolean(text?.trim())

/** Captured embeds that carry readable content of their own, beyond the words themselves. */
export function readableEmbeds(post: SourceActivity) {
  const event = post.source_event
  if (event?.capture_status !== "complete" || cardWords(post) !== null) return []
  return event.embeds.filter(
    (e) =>
      (hasText(e.title) || hasText(e.description) || e.fields.some((f) => hasText(f.name) || hasText(f.value))) &&
      !(e.fields.length === 0 && !hasText(e.title) && isLabelOnly((e.description ?? "").trim())),
  )
}

/** A compact one-line excerpt for a list: whitespace folded, and empty for a post that is only a label or a picture. */
export function readableText(post: SourceActivity, guru = ""): string {
  let source = readingText(post, guru)
  const embed = readableEmbeds(post)[0]
  if (!source && embed) {
    source = [embed.title, embed.description, ...embed.fields.flatMap((f) => [f.name, f.value])].filter(hasText).join(" ")
  }
  const words = source.split(/\s+/).filter(Boolean).join(" ")
  return isLabelOnly(words) ? "" : words
}

export const enteredByOwner = (post: SourceActivity) => post.destinations.some((d) => (d.orders ?? []).some((o) => o.client_id.startsWith("manual-")))

/** What the interpreter decided, in the words a trader would use. */
export function decisionTitle(post: SourceActivity): string {
  switch (post.decision) {
    case "trade": return "Trade"
    case "review": return "Needs review"
    case "ignore": return "Ignored"
    case null: return post.capture_status === "historical" ? "Historical" : codeWords(post.parse_status)
  }
}

/** What the post asked for, in plain words: "Buy ABC at $12.34 and 1 more". */
export function headline(post: SourceActivity): string {
  const first = post.instructions[0]
  const stops = post.stops ?? []
  if (!first && stops[0]) return stopPhrase(stops[0].symbol, stops[0].stop_price) + (stops.length > 1 ? ` and ${stops.length - 1} more` : "")
  if (!first) {
    if (enteredByOwner(post)) return "You entered the trade"
    if (post.reading?.kind === "chatter") return "Just chat, nothing to trade"
    switch (post.decision) {
      case "ignore": return "Not a trade"
      case "review": return "Needs your review"
      case "trade": return "Trade with no instructions"
      default: return post.capture_status === "historical" ? "Earlier message" : "Reading the message…"
    }
  }
  const more = post.instructions.length - 1 + stops.length
  const rest = more > 0 ? ` and ${more} more` : ""
  return instructionPhrase(first) + rest
}
