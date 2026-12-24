import styles from "./phone.module.css"

/** Placing an order takes a slide, so a stray tap never trades; anything else is a plain button. */
const ORDERS = ["confirmManualOrders", "confirmLotSale"]

/** What the slide says it does, from the question's own first word: "Slide to sell". */
export const slideWord = (question: string): string => `Slide to ${/^(buy|sell|place)\b/i.exec(question)?.[1]?.toLowerCase() ?? "confirm"}`

/** Who shows the Mac's question about a request, when it is not a dialog of its own: a sheet that already says what it is about. By the request itself. */
export const askHere = new WeakMap<object, (text: string) => Promise<boolean>>()

/** How far along its track the knob must be let go to count. */
const FAR = 0.88

/** A knob to drag across; `data-held` while a finger is on it or Confirm is up. A tap alone does nothing but bring up a plain Confirm, for a hand or a VoiceOver that cannot slide. */
export function slider(words: string, done: () => void): HTMLElement {
  const box = document.createElement("div")
  const track = document.createElement("div")
  const knob = document.createElement("button")
  track.className = styles.slide
  track.append(document.createTextNode(words), knob)
  knob.type = "button"
  knob.setAttribute("aria-label", words)
  box.append(track)
  let from: number | null = null
  let slid = false
  const room = () => track.clientWidth - knob.offsetWidth - 10
  const moved = (event: PointerEvent) => Math.max(0, Math.min(room(), event.clientX - from!))
  const put = (x: number, letGo = false) => {
    track.toggleAttribute("data-let-go", letGo)
    track.style.setProperty("--x", `${x}px`)
    track.style.setProperty("--far", String(room() > 0 ? x / room() : 0))
  }
  knob.onpointerdown = (event) => {
    knob.setPointerCapture(event.pointerId)
    from = event.clientX
    slid = false
    track.toggleAttribute("data-held", true)
  }
  knob.onpointermove = (event) => {
    if (from === null) return
    slid ||= Math.abs(event.clientX - from) > 6
    put(moved(event))
  }
  knob.onpointerup = (event) => {
    if (from === null) return
    const far = moved(event) >= room() * FAR
    from = null
    track.removeAttribute("data-held")
    put(far ? room() : 0, true)
    if (far) done()
  }
  knob.onpointercancel = () => {
    from = null
    track.removeAttribute("data-held")
    put(0, true)
  }
  knob.onclick = () => {
    if (slid || box.childElementCount > 1) return
    const plain = document.createElement("button")
    plain.type = "button"
    plain.className = styles.soft
    plain.textContent = "Confirm"
    plain.onclick = done
    track.toggleAttribute("data-held", true)
    box.append(plain)
  }
  return box
}

/** The Mac's own confirmation, shown on the phone: its first paragraph is the question, the rest what it means. Closing it is a no. */
export function askOwner(text: string, act: string): Promise<boolean> {
  const [question = "", ...rest] = text.split("\n\n")
  const dialog = document.createElement("dialog")
  dialog.className = styles.ask
  const add = (tag: string, words: string, into: HTMLElement = dialog) => {
    const element = document.createElement(tag)
    element.textContent = words // never as HTML: a stock's or an account's name is in it
    into.append(element)
    return element
  }
  const title = add("h2", question)
  title.id = "asked"
  dialog.setAttribute("aria-labelledby", title.id)
  for (const paragraph of rest) add("p", paragraph)
  const yes = () => dialog.close("yes")
  if (ORDERS.includes(act)) dialog.append(slider(slideWord(question), yes))
  else {
    const button = add("button", "Confirm")
    button.className = styles.solid
    button.onclick = yes
  }
  const cancel = add("button", "Cancel")
  cancel.className = styles.soft
  cancel.onclick = () => dialog.close()
  // An open sheet takes a touch outside itself as closing it; this question is not outside, it is on top.
  dialog.onpointerdown = (event) => event.stopPropagation()
  document.body.append(dialog)
  dialog.showModal()
  return new Promise((answer) =>
    dialog.addEventListener("close", () => {
      dialog.remove()
      answer(dialog.returnValue === "yes")
    }),
  )
}
