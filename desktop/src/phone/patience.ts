/** How long a read is tried again before the phone says the Mac is away. */
const PATIENCE_MS = 10_000
const PAUSE_MS = 700

type Page = Pick<Document, "hidden" | "addEventListener" | "removeEventListener">

const shown = (page: Page) =>
  new Promise<void>((done) => {
    const look = () => {
      if (page.hidden) return
      page.removeEventListener("visibilitychange", look)
      done()
    }
    page.addEventListener("visibilitychange", look)
    look()
  })

/**
 * Asks again for a while when the Mac does not answer, since a phone loses its line for a moment each time it is unlocked or leaves Wi-Fi.
 * Only for questions: an action could be done twice. iOS cuts every request of an app in the background, so that time does not count.
 */
export async function patiently<T>(ask: () => Promise<T>, page: Page = document): Promise<T> {
  let since = Date.now()
  for (;;) {
    try {
      return await ask()
    } catch (error) {
      if (page.hidden) {
        await shown(page)
        since = Date.now()
      } else if (Date.now() - since > PATIENCE_MS) throw error
      else await new Promise((done) => setTimeout(done, PAUSE_MS))
    }
  }
}
