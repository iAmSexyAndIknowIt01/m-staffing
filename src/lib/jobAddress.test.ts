import { describe, expect, it } from "vitest"
import { parseJobAddress } from "./jobAddress"

describe("parseJobAddress", () => {
  it("хоосон бол бүгд null", () => {
    expect(parseJobAddress({})).toEqual({ ok: true, data: { address: null, address_lat: null, address_lng: null } })
  })

  it("хаягийг тайрч, координатыг хүлээн авна", () => {
    expect(parseJobAddress({ address: "  СБД, 1-р хороо ", address_lat: 47.9184, address_lng: "106.9177" })).toEqual({
      ok: true,
      data: { address: "СБД, 1-р хороо", address_lat: 47.9184, address_lng: 106.9177 },
    })
  })

  it("координатгүй зөвхөн хаягийг зөвшөөрнө", () => {
    expect(parseJobAddress({ address: "Хан-Уул", address_lat: null, address_lng: null }).ok).toBe(true)
  })

  it("буруу утгыг татгалзана", () => {
    expect(parseJobAddress({ address: "x".repeat(301) }).ok).toBe(false)
    expect(parseJobAddress({ address: 5 }).ok).toBe(false)
    expect(parseJobAddress({ address_lat: 47.9 }).ok).toBe(false)
    expect(parseJobAddress({ address_lat: 95, address_lng: 106 }).ok).toBe(false)
    expect(parseJobAddress({ address_lat: "abc", address_lng: 106 }).ok).toBe(false)
  })
})
