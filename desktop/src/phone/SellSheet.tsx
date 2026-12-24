import { type ReactNode, useEffect, useRef, useState } from "react"
import type { PositionLot } from "../../shared/contract"
import { decMul, decText, parseDec } from "@/features/account/decimal"
import { saleChoices, saleOutcome } from "@/features/account/lot-sale"
import { useCalls } from "@/features/activity/calls-store"
import { signedMoney } from "@/lib/format"
import { shareCount, sharesText, usd } from "@/lib/quantity"
import { slider } from "./ask"
import { toneOf } from "./Line"
import { Choices } from "./parts"
import { type Sale, startSale } from "./sale"
import styles from "./phone.module.css"

/** What to sell: a stock of an account, from the buys that have shares left. One guru's buys of a stock are one, so there is more than one only when several gurus called it. */
export interface SellTarget {
  accountId: string
  symbol: string
  lots: PositionLot[]
  /** The one the sheet starts on. */
  lot: PositionLot
  /** Its price now, for the figures shown while the Mac checks. */
  price: string | null
}

/** The Mac drops a checked price after thirty seconds, so it is checked again before that, and a slide later than LATE is not sent. */
const FRESH_MS = 21_000
const LATE_MS = 27_000
/** A sheet nobody touches stops checking after this many times. */
const CHECKS = 3
/** Trying one amount after another checks only the one settled on. */
const SETTLE_MS = 300

function Slide({ words, off, done }: { words: string; off: boolean; done: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const yes = useRef(done)
  yes.current = done
  useEffect(() => box.current!.replaceChildren(slider(words, () => yes.current())), [words])
  return <div ref={box} className={styles.goes} inert={off} />
}

function Rows({ rows }: { rows: [name: string, value: ReactNode, tone?: string][] }) {
  return (
    <dl className={styles.deal}>
      {rows.map(([name, value, tone]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd data-tone={tone}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Selling a stock in one sheet: how much, what it comes to, and the Mac's question, which the slide answers. All of it is chosen to begin with. */
export function SellSheet({ target, onClose }: { target: SellTarget; onClose: () => void }) {
  const { accountId, symbol, lots } = target
  const { nameOf } = useCalls()
  const dialog = useRef<HTMLDialogElement>(null)
  const [lot, setLot] = useState(target.lot)
  const [part, setPart] = useState("All")
  const [check, setCheck] = useState(1)
  const [sale, setSale] = useState<Sale | { name: "old" }>({ name: "checking" })
  const [seen, setSeen] = useState<{ at: number; price: string | null; limit: string | null; money: string }>({ at: 0, price: target.price, limit: null, money: "" })
  const choices = saleChoices(parseDec(lot.remaining_qty) ?? 0n, symbol)
  const shares = (choices.find((c) => c.title === part) ?? choices.at(-1))?.amount ?? 0n
  const qty = decText(shares)

  useEffect(() => dialog.current!.showModal(), [])

  useEffect(() => {
    let stop: (() => void) | undefined
    setSale({ name: "checking" })
    const settled = setTimeout(
      () => {
        stop = startSale({ accountId, lotId: lot.lot_id, held: lot.remaining_qty, qty }, (next) => {
          if (next.name === "ready") setSeen({ at: Date.now(), price: next.price, limit: next.plan.limit_price, money: next.money })
          setSale(next)
        })
      },
      check === 1 ? SETTLE_MS : 0,
    )
    return () => {
      clearTimeout(settled)
      stop?.()
    }
  }, [accountId, lot, qty, check])

  // Checked again before the price is too old, but never under a finger that is already sliding.
  useEffect(() => {
    if (sale.name !== "ready") return
    const timer = setInterval(() => {
      if (Date.now() - seen.at < FRESH_MS || dialog.current?.querySelector("[data-held]")) return
      if (check < CHECKS) setCheck(check + 1)
      else setSale({ name: "old" })
    }, 1000)
    return () => clearInterval(timer)
  }, [sale.name, seen.at, check])

  const choose = (change: () => void) => {
    change()
    setCheck(1)
  }
  const busy = sale.name === "selling"
  const close = () => dialog.current!.close()
  const gain = (sold: bigint, price: string | null): [string, string, string] | null => {
    const [now, bought] = [parseDec(price), parseDec(lot.average_price)]
    if (now === null || bought === null) return null
    const made = decText(decMul(sold, now - bought))
    return [now >= bought ? "Gain" : "Loss", signedMoney(made), toneOf(Number(made))]
  }
  const comesTo = (sold: bigint, price: string | null) => usd(decText(decMul(sold, parseDec(price) ?? 0n)))
  const kept = <T,>(rows: (T | null | false)[]) => rows.filter((row): row is T => Boolean(row))

  let body: ReactNode
  if (sale.name === "done" && sale.result.status === "filled") {
    const sold = parseDec(sale.result.filled_qty) ?? 0n
    const price = sale.result.filled_avg_price
    body = (
      <>
        <svg className={styles.tick} viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="32" />
          <path d="m20 33 8 8 17-18" />
        </svg>
        <h2 id="selling" role="status">{`Sold ${shareCount(sold, symbol).replace("≈", "")} ${symbol}`}</h2>
        <Rows rows={kept([["Price", usd(price)], ["You got", comesTo(sold, price)], gain(sold, price)])} />
        <button type="button" className={styles.solid} onClick={close}>Done</button>
      </>
    )
  } else if (sale.name === "done" || sale.name === "blocked" || sale.name === "unsure") {
    const said = sale.name === "done" ? saleOutcome(sale.result, symbol) : null
    const failed = (sale.name === "blocked" && !sale.moved) || (sale.name === "done" && said?.tone === "destructive")
    const why = sale.name === "blocked" ? sale.why : [sale.name === "unsure" ? sale.why : said!.tone === "neutral" ? "Alpaca has the order. You can close this: Home shows it once it is sold." : said!.detail]
    body = (
      <>
        <h2 id="selling" role="status">{said?.title ?? (sale.name === "unsure" ? "Not sure it went out" : `${symbol} can’t be sold right now`)}</h2>
        {why.map((line) => <p key={line}>{line}</p>)}
        {sale.name === "unsure" && <button type="button" className={styles.solid} onClick={sale.again}>Check again</button>}
        {failed && <button type="button" className={styles.solid} onClick={() => setCheck(check + 1)}>Try again</button>}
        <button type="button" className={failed || sale.name === "unsure" ? styles.soft : styles.solid} onClick={close}>{sale.name === "done" && !failed ? "Done" : "Close"}</button>
      </>
    )
  } else {
    body = (
      <>
        <h2 id="selling">{lots.length > 1 ? `Sell ${symbol}` : part === "All" ? `Sell all ${symbol}` : `Sell ${part} of ${symbol}`}</h2>
        {lots.length > 1 && <Choices className={styles.parts} label="Whose call" value={lot.lot_id} disabled={busy} options={lots.map((l) => ({ value: l.lot_id, label: l.guru_id ? nameOf(l.guru_id) : "A post" }))} onChange={(id) => choose(() => setLot(lots.find((l) => l.lot_id === id)!))} />}
        <Choices className={styles.parts} label="How much" value={part} disabled={busy} options={choices.map((c) => ({ value: c.title, label: c.title }))} onChange={(next) => choose(() => setPart(next))} />
        <Rows rows={kept([["Shares", shareCount(shares, symbol).replace("≈", "")], ["You get about", comesTo(shares, seen.price)], ["At", seen.limit ? `${usd(seen.limit)} or better` : "Checking"], gain(shares, seen.price)])} />
        <p role="status">{sale.name === "old" ? "This price is a minute old." : seen.money || "Checking the price"}</p>
        {sale.name === "old" ? (
          <button type="button" className={styles.solid} onClick={() => setCheck(1)}>Check the price again</button>
        ) : busy ? (
          <div className={styles.slide}>Selling</div>
        ) : (
          <Slide
            key={check}
            words={`Slide to sell ${sharesText(shares, symbol).replace("≈", "")}`}
            off={sale.name !== "ready"}
            done={() => {
              if (sale.name === "ready" && Date.now() - seen.at < LATE_MS) sale.sell()
              else setCheck(check + 1)
            }}
          />
        )}
        <button type="button" className={styles.soft} disabled={busy} onClick={close}>Cancel</button>
      </>
    )
  }
  return (
    <dialog ref={dialog} className={styles.ask} aria-labelledby="selling" onCancel={(event) => busy && event.preventDefault()} onClose={onClose}>
      {body}
    </dialog>
  )
}
