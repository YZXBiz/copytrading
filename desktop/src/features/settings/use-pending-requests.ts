import { useResult } from "@/lib/use-result"
import { pendingCount } from "./proposals"

/**
 * How many agent requests wait for the owner. Read again every few seconds, so a request from an agent shows without a visit to Agent access.
 * shortcut: a decision clears the count on the next read, up to five seconds later; share one read with the Requests card if that lag shows.
 */
export function usePendingRequests(): number {
  const proposals = useResult(() => window.copytrading.read.listProposals(), "pending-requests", 5000)
  return proposals.status === "ready" ? pendingCount(proposals.data) : 0
}
