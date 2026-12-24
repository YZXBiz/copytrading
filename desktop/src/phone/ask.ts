import styles from "./phone.module.css"

/** The Mac's own confirmation, shown on the phone: its first paragraph is the question, the rest what it means. Closing it is a no. */
export function askOwner(text: string): Promise<boolean> {
  const [question = "", ...rest] = text.split("\n\n")
  const dialog = document.createElement("dialog")
  dialog.className = styles.ask
  const add = (tag: string, words: string, into: HTMLElement = dialog) => {
    const element = document.createElement(tag)
    element.textContent = words // never as HTML: a stock's or an account's name is in it
    into.append(element)
    return element
  }
  add("h2", question)
  for (const paragraph of rest) add("p", paragraph)
  const buttons = add("div", "")
  add("button", "Cancel", buttons).onclick = () => dialog.close()
  add("button", "Confirm", buttons).onclick = () => dialog.close("yes")
  document.body.append(dialog)
  dialog.showModal()
  return new Promise((answer) =>
    dialog.addEventListener("close", () => {
      dialog.remove()
      answer(dialog.returnValue === "yes")
    }),
  )
}
