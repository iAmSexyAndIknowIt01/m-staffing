import { describe, expect, test, vi } from "vitest"

vi.mock("@/lib/session", () => ({ getSession: async () => null }))
vi.mock("@/lib/supabase", () => ({ supabase: {} }))
vi.mock("@/lib/mailer", () => ({ sendEmail: async () => {}, escapeHtml: (s: string) => s }))

const { generateTempPassword, isTempPasswordExpired } = await import("@/lib/teamServer")
const { validateNewPassword } = await import("@/lib/password")

describe("generateTempPassword", () => {
  test("XXXX-XXXX-XXXX хэлбэртэй, андуурагдах тэмдэгтгүй, нууц үгийн шаардлага хангана", () => {
    for (let i = 0; i < 200; i++) {
      const pw = generateTempPassword()
      expect(pw).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/)
      expect(pw).not.toMatch(/[01OIlo]/)
      expect(validateNewPassword(pw)).toBeNull()
    }
  })

  test("давтагдахгүй", () => {
    const set = new Set(Array.from({ length: 500 }, generateTempPassword))
    expect(set.size).toBe(500)
  })
})

describe("isTempPasswordExpired", () => {
  const past = new Date(Date.now() - 1000).toISOString()
  const future = new Date(Date.now() + 60_000).toISOString()
  test("түр нууц үгтэй гишүүнд л хугацаа үйлчилнэ", () => {
    expect(isTempPasswordExpired({ must_change_password: true, invite_expires_at: past })).toBe(true)
    expect(isTempPasswordExpired({ must_change_password: true, invite_expires_at: null })).toBe(true)
    expect(isTempPasswordExpired({ must_change_password: true, invite_expires_at: future })).toBe(false)
    expect(isTempPasswordExpired({ must_change_password: false, invite_expires_at: past })).toBe(false)
  })
})
