import type { ButtonHTMLAttributes, ReactNode } from "react"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import styles from "./desk.module.css"

/** A round button that is only an icon: it says its name on hover, and to a screen reader. `side` keeps the name inside the window. */
export function IconButton({ label, side = "bottom", children, className, ...props }: { label: string; side?: "top" | "bottom" | "left" | "right"; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Tooltip content={label} side={side}>
      <button type="button" aria-label={label} className={[styles.icon, className].filter(Boolean).join(" ")} {...props}>
        {children}
      </button>
    </Tooltip>
  )
}
