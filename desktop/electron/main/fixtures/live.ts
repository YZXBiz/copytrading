import type { AccountOverviewPage, GuruPerformance, SetupView, SourceActivity, SourceActivityPage } from "../../../shared/contract"

// COPYTRADING_FIXTURE_SCENE=live: the samples in the shape most setups have. One guru into one real account with a long name, a paper
// account beside it, every post in a relay's card with the guru's name before the words, mostly talk, and only a few days of sales. A page that only looks right on
// tidy samples shows it here.

const REAL = "my-long-named-live-account"
const PAPER = "zhap-account-2"
/** The engine sends a coded id for each guru; their name is only in the setup. */
const coded = <T>(value: T): T => JSON.parse(JSON.stringify(value).replaceAll('"guru_id":"赵哥"', '"guru_id":"guru-0a1b2c3d"'))
const TALK = [
  ["2026-11-03T18:58:00Z", "样本：这个位置我不追，等回踩再看，仓位重的可以先减一点放着，跌破前低再重新算计划"],
  ["2026-11-03T18:51:00Z", "样本：量缩的时候走得慢，容易来回洗，所以分批进，不要一次打满，留一点等更低的位置"],
  ["2026-11-02T19:42:00Z", "(100+120)/2 附近再看"],
  ["2026-11-02T18:05:00Z", "今天量不够，没有新的计划"],
  ["2026-11-02T16:30:00Z", "开盘半小时不要动手，先看方向"],
  ["2026-11-01T20:12:00Z", "周末复盘一下这周的几笔，赢的都是等回踩进的，追高的那笔最后也是运气"],
] as const

const inRealMoney = <T>(value: T): T => JSON.parse(JSON.stringify(value).replaceAll(PAPER, REAL).replaceAll('"environment":"paper"', '"environment":"live"'))

/** The post as a relay sends it on: only a mention outside, and a card with the name before the words. */
const relayed = (post: SourceActivity): SourceActivity => {
  const description = post.text.startsWith("赵哥") ? post.text : `赵哥-股票：   ${post.text}`
  const event = post.source_event ?? { event_type: "MESSAGE_CREATE", message_id: null, channel_id: null, author_id: null, timestamp: post.source_at, attachments: [], attachments_omitted: 0, payload_bytes: 1, capture_status: "complete" }
  return { ...post, text: `@everyone\n${description}`, source_event: { ...event, content: "@everyone", embeds: [{ title: null, description, fields: [] }] } as SourceActivity["source_event"] }
}

const CHANGES: Record<string, (value: never) => unknown> = {
  getAccounts: (page: AccountOverviewPage) => {
    const real = inRealMoney(page.items[0]!)
    return { ...page, items: [real, { ...page.items[0]!, positions: [], total_exposure_usd: "0", balance: { ...page.items[0]!.balance!, equity: "3001.14", cash: "3001.14", day_change_usd: "0.00" } }] }
  },
  getSourceActivity: (page: SourceActivityPage) => {
    const talk = page.items.find((p) => p.decision === "ignore")!
    const items = [...page.items.filter((p) => p.guru_id === "赵哥"), ...TALK.map(([source_at, text], i) => ({ ...talk, sequence: 1000 + i, source_id: `${talk.source_id}:${i}`, source_at, text }))]
    return { ...page, items: inRealMoney(items.sort((a, b) => b.source_at.localeCompare(a.source_at))).map((p, i) => relayed({ ...p, sequence: 900 - i })) }
  },
  getSetup: (setup: SetupView) => {
    const c = inRealMoney(setup.configuration!)
    return { ...setup, configuration: { ...c, accounts: [{ ...c.accounts[0]!, id: PAPER, environment: "paper" }, c.accounts[0]!], profiles: c.profiles.slice(0, 1), routes: c.routes.slice(0, 1) } }
  },
  getGuruPerformance: (p: GuruPerformance) => ({
    ...p, realized_usd: "33.78", unrealized_usd: "7.22", closed_trades: 4, winning_trades: 4,
    best: { symbol: "SOXL", profit_usd: "12.86", closed_on: "2026-10-28", source_id: "discord:1100000000000000001:1", excerpt: "", posted_at: "2026-10-28T15:00:00Z" },
    worst: { symbol: "SOXS", profit_usd: "2.31", closed_on: "2026-11-02", source_id: "discord:1100000000000000001:2", excerpt: "", posted_at: "2026-11-02T15:00:00Z" },
    series: [{ day: "2026-10-28", cumulative_usd: "31.47" }, { day: "2026-11-02", cumulative_usd: "33.78" }],
  }),
}

/** One read's answer, changed into this scene's shape. */
export const asLive = (name: string, value: unknown): unknown => coded(CHANGES[name] ? CHANGES[name](value as never) : inRealMoney(value))
