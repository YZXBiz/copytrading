import type { SVGProps } from "react"

export function PhoneIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" {...props}>
      <rect opacity="0.4" x="6" y="3" width="12" height="18" rx="3" fill="currentColor" stroke="none" />
      <rect x="6" y="3" width="12" height="18" rx="3" />
      <path d="M11 17.75h2" />
    </svg>
  )
}
