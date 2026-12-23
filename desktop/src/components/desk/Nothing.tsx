import type { ReactNode } from "react"
import desk from "./desk.module.css"

/** What a list says when there is nothing in it: why, in one line, and the one thing to do about it when there is one. */
export function Nothing({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className={desk.none}>
      <strong>{title}</strong>
      <span>{description}</span>
      {action}
    </div>
  )
}
