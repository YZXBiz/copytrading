import type { SourceActivity } from "../../../shared/contract"
import { reasonText } from "@/lib/reasons"
import { callHeadline, callNote, callsOf, enteredByOwner, headline, isRepost, noCallLine } from "./reading"
import styles from "./calls.module.css"

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** How the reader took the post, under the guru's words: one line per call, with what the call left out. */
export function ReadAs({ post }: { post: SourceActivity }) {
  const { reading } = post
  const calls = reading ? callsOf(reading) : []
  if (calls.length === 0) {
    const line = reading ? noCallLine(reading) : headline(post)
    return (
      <p className={styles.under}>
        {/[.!?。！？]$/.test(line) ? line : `${line}.`}
        {enteredByOwner(post) ? " You entered the trade yourself." : !reading && post.parser_reason ? ` ${reasonText(post.parser_reason)}` : ""}
      </p>
    )
  }
  return calls.map((call, i) => {
    const { title, detail } = callHeadline(call)
    const rest = [detail, callNote(call), isRepost(call) ? "a re-post of an earlier call" : null].filter((part): part is string => Boolean(part)).map(lower)
    return (
      <p key={i} className={styles.under}>
        Read as “{title}”{rest.length > 0 ? `, ${rest.join(", ")}` : ""}
      </p>
    )
  })
}
