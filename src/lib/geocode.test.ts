import { describe, expect, it } from "vitest"
import { shortenAddress } from "./geocode"

describe("shortenAddress", () => {
  it("шуудангийн код, улсын нэр, монгол бичгийн давхар нэрийг хасна", () => {
    expect(shortenAddress("Цайз, Баянзүрх дүүрэг, Улаанбаатар, 13380, Монгол улс ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ")).toBe(
      "Цайз, Баянзүрх дүүрэг, Улаанбаатар"
    )
  })
})
