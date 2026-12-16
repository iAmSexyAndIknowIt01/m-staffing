import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"
import { parseIncoming, splitMessage, verifySignature } from "./metaMessenger"

const SECRET = "test-secret"
const sign = (body: string) => "sha256=" + createHmac("sha256", SECRET).update(body).digest("hex")

describe("verifySignature", () => {
  const body = JSON.stringify({ object: "page", entry: [] })

  it("зөв гарын үсгийг хүлээн авна", () => {
    expect(verifySignature(body, sign(body), SECRET)).toBe(true)
  })

  it("буруу, хоосон, өөрчлөгдсөн биеийг татгалзана", () => {
    expect(verifySignature(body, null, SECRET)).toBe(false)
    expect(verifySignature(body, "sha256=abc", SECRET)).toBe(false)
    expect(verifySignature(body + " ", sign(body), SECRET)).toBe(false)
    expect(verifySignature(body, sign(body), "other-secret")).toBe(false)
  })
})

describe("parseIncoming", () => {
  it("Messenger-ийн текст мессежийг гаргана", () => {
    const out = parseIncoming({
      object: "page",
      entry: [{ messaging: [{ sender: { id: "u1" }, message: { mid: "m1", text: "  Сайн уу  " } }] }],
    })
    expect(out).toEqual([{ platform: "messenger", senderId: "u1", mid: "m1", text: "Сайн уу" }])
  })

  it("Instagram-ыг танина, зурагтай мессежийг text=null болгоно", () => {
    const out = parseIncoming({
      object: "instagram",
      entry: [{ messaging: [{ sender: { id: "ig1" }, message: { mid: "m2", attachments: [{}] } }] }],
    })
    expect(out).toEqual([{ platform: "instagram", senderId: "ig1", mid: "m2", text: null }])
  })

  it("echo, уншсан төлөв, үл мэдэгдэх объектыг алгасна", () => {
    expect(
      parseIncoming({
        object: "page",
        entry: [
          {
            messaging: [
              { sender: { id: "page" }, message: { mid: "m3", text: "hi", is_echo: true } },
              { sender: { id: "u1" }, read: { watermark: 1 } },
            ],
          },
        ],
      }),
    ).toEqual([])
    expect(parseIncoming({ object: "whatsapp_business_account", entry: [] })).toEqual([])
    expect(parseIncoming(null)).toEqual([])
  })
})

describe("splitMessage", () => {
  it("богино текстийг хуваахгүй", () => {
    expect(splitMessage("Сайн байна уу", 1000)).toEqual(["Сайн байна уу"])
  })

  it("урт текстийг хязгаараас хэтрүүлэхгүй хуваана", () => {
    const text = Array.from({ length: 60 }, (_, i) => `Өгүүлбэр ${i} энд байна.`).join(" ")
    const parts = splitMessage(text, 200)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every((p) => p.length <= 200)).toBe(true)
    expect(parts.join(" ").replace(/\s+/g, " ")).toBe(text)
  })
})
