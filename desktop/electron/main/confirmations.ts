import type {
  AccountControlCommand,
  AgentAccess,
  AccountPolicy,
  AgentProposal,
  LotSaleConfirmation,
  LotSalePreview,
  ManualConfirmation,
  ManualOrderPlan,
  ManualOrderPreview,
  PendingRestoreCandidate,
  TradingConfiguration,
} from "../../shared/contract"
import { limitTitle, limitValue } from "../../shared/proposal-words"

// The words of every confirmation dialog. They come from what the engine told main (a preview it
// planned, the proposal it holds, the saved setup), never from text the renderer sends, so the
// dialog says what will happen even if the page asking is wrong about it.

/** A request main will not send: the message goes back to the page as the error. */
export class Refusal extends Error {}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "4.96" for the engine's "4.960000": the same amount, without the zeros. */
const plain = (qty: string) => (qty.includes(".") ? qty.replace(/\.?0+$/, "") : qty)

export function orderText(plan: ManualOrderPlan | null, account: string): string {
  if (!plan) throw new Refusal("The engine planned no order for this preview.")
  const sell = plan.side === "sell"
  const price = plan.limit_price ? `at $${plan.limit_price} or better` : "at the market price"
  return `${sell ? "Sell" : "Buy"} ${plain(plan.qty)} ${plan.symbol} ${price} ${sell ? "from" : "in"} ${account}`
}

function seenPreview<T extends { request: { account_id: string } }>(seen: Map<string, unknown>, id: string, account: string): T {
  const preview = seen.get(id) as T | undefined
  if (!preview) throw new Refusal("This order was not previewed in this session. Preview it again.")
  if (preview.request.account_id !== account) throw new Refusal("This preview belongs to a different account.")
  return preview
}

/** The last line of a dialog that places orders. Only an account known to be paper reads as paper; anything else is real money. */
function moneyLine(environments: (string | null | undefined)[], one = false): string {
  const paper = environments.every((e) => e === "paper")
  if (one) return paper ? "This places a paper order." : "This places a real order with real money."
  return paper ? "This places paper orders." : "This places real orders with real money."
}

export function lotSaleText(sale: LotSaleConfirmation, seen: Map<string, unknown>): string {
  const preview = seenPreview<LotSalePreview>(seen, sale.preview_id, sale.account_id)
  return `${orderText(preview.plan, sale.account_id)}?\n\n${moneyLine([preview.environment], true)}`
}

export function manualOrdersText(commands: ManualConfirmation[], seen: Map<string, unknown>): string {
  const previews = commands.map((c) => seenPreview<ManualOrderPreview>(seen, c.preview_id, c.account_id))
  const lines = previews.map((p, i) => orderText(p.plan, commands[i].account_id))
  const money = moneyLine(previews.map((p) => p.environment), commands.length === 1)
  return commands.length === 1 ? `${lines[0]}?\n\n${money}` : `Place ${plural(lines.length, "order")}?\n\n${lines.join("\n")}\n\n${money}`
}

const joinAnd = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`)

/** One line per route, so a guru is never named against an account it does not copy into. */
function routeLines(configuration: TradingConfiguration): { lines: string[]; live: boolean } {
  const environment = (id: string) => configuration.accounts.find((a) => a.id === id)?.environment ?? "unknown"
  const lines = configuration.routes.map((route) => {
    const guru = configuration.profiles.find((p) => p.guru_id === route.guru_id && p.profile_revision === route.profile_revision)
    return `${guru?.display_name ?? route.guru_id} into ${joinAnd(route.connections.map((c) => `${c.account_id} (${environment(c.account_id)})`))}`
  })
  return { lines, live: configuration.routes.some((r) => r.connections.some((c) => environment(c.account_id) === "live")) }
}

export function startText(configuration: TradingConfiguration): string {
  const { lines, live } = routeLines(configuration)
  return `Start copying?\n\n${lines.join("\n")}\n\n${moneyLine([live ? "live" : "paper"])}`
}

/** Applying an edited setup while copying: what will copy where, which limits change, and what happens to copying meanwhile. */
export function applyText(saved: TradingConfiguration, requested: TradingConfiguration): string {
  const { lines, live } = routeLines(requested)
  const changes = [...limitLines(saved, requested), ...alertLines(saved, requested)]
  return [
    "Apply changes?",
    lines.join("\n"),
    ...(changes.length ? [changes.join("\n")] : []),
    "Copying pauses for a few seconds, checks every connection, and starts with the new setup. A post sent meanwhile is still copied. If a check fails, your saved setup starts again.",
    moneyLine([live ? "live" : "paper"]),
  ].join("\n\n")
}

/** Where alerts go, when the change moves them. */
function alertLines(saved: TradingConfiguration, requested: TradingConfiguration): string[] {
  const where = (n: TradingConfiguration["notification"]) => (!n ? "off" : n.service === "telegram" ? `Telegram chat ${n.chat_id}` : "Discord")
  return where(saved.notification) === where(requested.notification) ? [] : [`Alerts: ${where(requested.notification)}`]
}

type Show = (value: string | number | boolean) => string
const USD: Show = (v) => `$${v}`
const FLAG: Show = (v) => (v ? "on" : "off")
// How each account limit's value is written; it is named as the Edit limits sheet names it, whose seconds and percent
// titles carry their unit. A limit missing here still shows, so no change goes unnamed.
const SHOW: Partial<Record<keyof AccountPolicy, Show>> = {
  max_order_usd: USD,
  max_symbol_usd: USD,
  max_total_usd: USD,
  daily_loss_cap_usd: USD,
  extended_hours: FLAG,
  overnight: FLAG,
  copy_exits: FLAG,
  approve_orders: FLAG,
  follow_stops: FLAG,
  recovery_preference: (v) => (v === "automatic" ? "resume by itself" : "wait for you"),
}
const limitLabel = (key: keyof AccountPolicy) => (key === "recovery_preference" ? "After a restart" : limitTitle(key))

/** What changing the saved limits to the requested ones does, account by account. */
function limitLines(saved: TradingConfiguration, requested: TradingConfiguration): string[] {
  return requested.accounts.flatMap((account) => {
    const before = saved.accounts.find((a) => a.id === account.id)?.policy
    if (!before) return []
    const keys = new Set([...Object.keys(before), ...Object.keys(account.policy)]) as Set<keyof AccountPolicy>
    const changes = [...keys]
      .filter((key) => before[key] !== account.policy[key])
      .map((key) => {
        const show = SHOW[key] ?? String
        return `${limitLabel(key)} ${show(before[key])} → ${show(account.policy[key])}`
      })
    return changes.length ? [`${account.id}: ${changes.join("; ")}`] : []
  })
}

export function limitsText(saved: TradingConfiguration, requested: TradingConfiguration): string {
  const lines = limitLines(saved, requested)
  if (!lines.length) throw new Refusal("No limit is different from the saved one.")
  return `Change copying limits now?\n\n${lines.join("\n")}\n\nCopying uses them from the next post.`
}

export const PAUSE_TEXT = "Pause all copying?\n\nNo new posts are copied into any account until you press Start copying."

export function controlText(command: AccountControlCommand): string {
  return command.action === "pause"
    ? `Pause buys in ${command.account_id}? New buys are not copied into it. Sells of what it holds still follow the guru.`
    : `Resume buys in ${command.account_id}?`
}

export const deleteRecordText = (accountId: string) =>
  `Delete the record of ${accountId}? Its shares stay at Alpaca; only this app's record of them goes.`

const RESTORE_DETAIL = "Copying pauses while it restores. If anything doesn't match your broker's records, nothing is replaced."

/** A backup the owner previewed this session, or the half-finished restore the engine holds. */
export function restoreText(accountIds: string[]): string {
  return `Replace this Mac's CopyTrading records with the backup (${accountIds.length ? accountIds.join(", ") : "no accounts"})?\n\n${RESTORE_DETAIL}`
}

export function candidateText(candidate: PendingRestoreCandidate | null, candidateId: string): string {
  if (!candidate || candidate.candidate_id !== candidateId) throw new Refusal("The engine has no restore waiting under that id.")
  return restoreText(candidate.account_ids)
}

export const ROLLBACK_TEXT = "Undo the restore and go back to your records from before?\n\nCopying pauses while it does."

const ACCESS_TEXT: Record<AgentAccess, string> = {
  off: "Turn off agent access?\n\nPrograms such as the copytrading command and MCP server can no longer reach CopyTrading.",
  read_pause: "Allow agents to read and pause?\n\nPrograms such as the copytrading command and MCP server can read your accounts and pause copying. They cannot ask you to approve anything.",
  propose:
    "Allow agents to read, pause, and ask for approval?\n\nPrograms such as the copytrading command and MCP server can read your accounts, pause copying, and ask for things that could trade. Each one waits for your approval here.",
}

export const PHONE_TEXT =
  "Use CopyTrading on your iPhone?\n\nOnly devices signed in to your Tailscale account can reach this Mac, and only the one phone you pair can open the app.\n\nThat phone can copy calls, sell, pause and start copying, with real money where an account is live. It asks you to confirm each time."

export function accessText(access: unknown): string {
  if (access !== "off" && access !== "read_pause" && access !== "propose") throw new Refusal("That is not a choice of agent access.")
  return ACCESS_TEXT[access]
}

export function proposalText(proposal: AgentProposal): string {
  if (proposal.state !== "pending") throw new Refusal(`This request is ${proposal.state.replace("_", " ")}.`)
  const s = proposal.subject
  switch (s.kind) {
    case "resume_account":
      return `Resume buys in ${s.account_id}?`
    case "set_recovery":
      return `After a restart, ${s.preference === "automatic" ? "resume copying into" : "wait for you before copying into"} ${s.account_id}?`
    case "confirm_manual_order": {
      const sell = s.side === "sell"
      const price = s.limit_price ? `at $${s.limit_price} or better` : "at the market price"
      return `${sell ? "Sell" : "Buy"} ${s.quantity} ${s.symbol} ${price} ${sell ? "from" : "in"} ${s.account_id}?\n\n${moneyLine([s.environment], true)}`
    }
    case "set_account_limits":
      return `Change ${s.account_id}: ${s.changes.map((c) => `${limitTitle(c.field)} to ${limitValue(c.field, c.value)}`).join(", ")}?`
    case "start_processing":
      return "Start copying the saved setup?"
    case "apply_setup":
      return "Check, save and start the setup an agent proposed? It touches live accounts."
  }
}
