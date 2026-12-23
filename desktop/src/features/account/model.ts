import type { AccountOverview } from "../../../shared/contract"

/** Positions worth a row: the broker keeps fractions of a cent after a sale. */
export const heldPositions = (account: AccountOverview) =>
  account.positions.filter((p) => Number(p.market_value ?? 0) >= 0.01)

/** Day change as a fraction of yesterday's close. */
export function dayChange(account: AccountOverview): { amount: number; fraction: number } | null {
  const b = account.balance
  if (!b) return null
  const amount = Number(b.day_change_usd)
  const close = Number(b.previous_close_equity)
  return { amount, fraction: close > 0 ? amount / close : 0 }
}
