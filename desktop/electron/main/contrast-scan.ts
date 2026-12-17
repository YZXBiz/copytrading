/**
 * Page script for `COPYTRADING_CAPTURE_CONTRAST=1 npm run capture`: the WCAG contrast of every visible text element
 * against the colour actually behind it, as one line per failing colour pair. Text needs 4.5:1; large text
 * (24px, or 18.66px bold) needs 3:1. Disabled and hidden text is not counted.
 */
export const CONTRAST_SCAN = `(() => {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 1
  const context = canvas.getContext("2d", { willReadFrequently: true })
  const rgba = (color) => {
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = color
    context.fillRect(0, 0, 1, 1)
    const d = context.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  const channel = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  const over = (top, under) => under.map((v, i) => top[i] * top[3] + v * (1 - top[3]))
  const behind = (element) => {
    const layers = []
    for (let e = element; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor)
      if (c[3] > 0) layers.push(c)
      if (c[3] >= 0.999) break
    }
    let colour = rgba(getComputedStyle(document.documentElement).backgroundColor).slice(0, 3)
    while (layers.length) colour = over(layers.pop(), colour)
    return colour
  }
  const fails = new Map()
  let count = 0
  for (const element of document.querySelectorAll("body *")) {
    if (element.closest("[disabled],[aria-disabled=true],[aria-hidden=true]")) continue
    if (![...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim())) continue
    const box = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    if (!box.width || !box.height || style.visibility === "hidden" || Number(style.opacity) === 0) continue
    count++
    const background = behind(element)
    const a = luminance(over(rgba(style.color), background))
    const b = luminance(background)
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    const size = parseFloat(style.fontSize)
    if (ratio >= (size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5)) continue
    const key = ratio.toFixed(2) + ":1 " + style.fontSize + " on rgb(" + background.map(Math.round).join(",") + ")"
    const seen = fails.get(key) ?? { times: 0, text: element.textContent.trim().slice(0, 30), cls: String(element.className).split(" ")[0] }
    seen.times++
    fails.set(key, seen)
  }
  const total = [...fails.values()].reduce((sum, fail) => sum + fail.times, 0)
  return [count + " text elements, " + total + " under contrast", ...[...fails].sort().map(([key, fail]) => "  " + key + "  x" + fail.times + '  "' + fail.text + '"  .' + fail.cls)].join("\\n")
})()`
