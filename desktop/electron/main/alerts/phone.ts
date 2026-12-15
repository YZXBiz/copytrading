import type { TradingConfiguration } from "../../../shared/contract"

const DISCORD_HOSTS = new Set(["discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"])

/** The request that delivers `text` to the owner's alerts target, as the engine's own alerts go; null when the target is not usable. */
export function phoneRequest(target: NonNullable<TradingConfiguration["notification"]>, token: string, text: string): { url: string; body: string } | null {
  if (target.service === "discord") {
    // The token is the webhook URL. Only Discord's own hosts are ever posted to.
    if (!URL.canParse(token.trim())) return null
    const url = new URL(token.trim())
    if (url.protocol !== "https:" || !DISCORD_HOSTS.has(url.hostname) || !url.pathname.startsWith("/api/webhooks/")) return null
    return { url: url.href, body: JSON.stringify({ content: text.slice(0, 2000), allowed_mentions: { parse: [] } }) }
  }
  if (!target.chat_id) return null
  return { url: `https://api.telegram.org/bot${token}/sendMessage`, body: JSON.stringify({ chat_id: target.chat_id, text }) }
}

/** Sends one alert to the owner's phone. Resolves false when it was not delivered; never throws, and never logs the token. */
export async function sendPhone(target: NonNullable<TradingConfiguration["notification"]>, token: string, text: string, post: typeof fetch = fetch): Promise<boolean> {
  const request = phoneRequest(target, token, text)
  if (!request) return false
  try {
    const response = await post(request.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: request.body, signal: AbortSignal.timeout(5_000) })
    return response.ok
  } catch {
    return false
  }
}
