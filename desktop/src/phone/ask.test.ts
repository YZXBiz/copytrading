import { expect, it } from "vitest"
import { slideWord } from "./ask"

it("the slide says what the Mac's question does", () => {
  expect(slideWord("Sell 0.668 CIFR at $7.87 or better from paper-1?")).toBe("Slide to sell")
  expect(slideWord("Buy 2 SOXL at the market price in paper-1?")).toBe("Slide to buy")
  expect(slideWord("Place 2 orders?")).toBe("Slide to place")
  expect(slideWord("BUYX is not a word it knows")).toBe("Slide to confirm")
})
