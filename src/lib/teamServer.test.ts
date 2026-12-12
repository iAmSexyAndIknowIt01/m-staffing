import { describe, expect, test, vi } from "vitest"

vi.mock("@/lib/session", () => ({ getSession: async () => null }))
vi.mock("@/lib/supabase", () => ({ supabase: {} }))
vi.mock("@/lib/mailer", () => ({ sendEmail: async () => {}, escapeHtml: (s: string) => s }))

const { generateTempPassword, isInviteExpired, safeSubjectName, excessMembers, seatHolders } = await import("@/lib/teamServer")
const { extraMembersFor, teamSeatsLabel } = await import("@/lib/planCatalog")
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

describe("isInviteExpired", () => {
  const past = new Date(Date.now() - 1000).toISOString()
  const future = new Date(Date.now() + 60_000).toISOString()
  test("түр нууц үгтэй гишүүнд л хугацаа үйлчилнэ", () => {
    expect(isInviteExpired({ must_change_password: true, invite_expires_at: past })).toBe(true)
    expect(isInviteExpired({ must_change_password: true, invite_expires_at: null })).toBe(true)
    expect(isInviteExpired({ must_change_password: true, invite_expires_at: future })).toBe(false)
    expect(isInviteExpired({ must_change_password: false, invite_expires_at: past })).toBe(false)
  })

  test("өөрийн бүртгэлтэй хүний урилга ч мөн адил хугацаатай (эзэнд ялгаагүй)", () => {
    expect(isInviteExpired({ status: "invited", must_change_password: false, invite_expires_at: past })).toBe(true)
    expect(isInviteExpired({ status: "invited", must_change_password: false, invite_expires_at: future })).toBe(false)
    expect(isInviteExpired({ status: "active", must_change_password: false, invite_expires_at: past })).toBe(false)
    // хуучин мөр: хугацаагүй урилга
    expect(isInviteExpired({ status: "invited", must_change_password: false, invite_expires_at: null })).toBe(false)
  })
})

describe("safeSubjectName", () => {
  test("мөр шилжилт, удирдлагын тэмдэгтийг хасаж богиносгоно", () => {
    expect(safeSubjectName("Acme\r\nBcc: x@y.mn")).toBe("Acme Bcc: x@y.mn")
    expect(safeSubjectName("   ")).toBe("Компани")
    expect(safeSubjectName("А".repeat(100))).toHaveLength(58)
  })
})

describe("багцын хэрэглэгчийн хязгаар", () => {
  test("M багц/туршилт: зөвхөн админ, Стандарт: +2, Премиум: +4", () => {
    expect(extraMembersFor("free")).toBe(0)
    expect(extraMembersFor("starter")).toBe(0)
    expect(extraMembersFor("standard")).toBe(2)
    expect(extraMembersFor("premium")).toBe(4)
    expect(teamSeatsLabel("starter")).toBe("Зөвхөн админ")
    expect(teamSeatsLabel("premium")).toBe("Админ + 4 хэрэглэгч")
  })

  const rows = [
    { id: "a", status: "active" as const, created_at: "2026-01-01T00:00:00Z" },
    { id: "b", status: "active" as const, created_at: "2026-02-01T00:00:00Z" },
    { id: "c", status: "disabled" as const, created_at: "2026-03-01T00:00:00Z" },
    { id: "d", status: "invited" as const, created_at: "2026-04-01T00:00:00Z" },
  ]

  test("түр хаасан гишүүн суудал эзлэхгүй", () => {
    expect(seatHolders(rows).map((r) => r.id)).toEqual(["a", "b", "d"])
  })

  test("Премиум → Стандарт: хамгийн сүүлд нэмсэн 1 гишүүн илүүдэнэ", () => {
    expect(excessMembers(rows, 2).map((r) => r.id)).toEqual(["d"])
  })

  test("Премиум → M багц: бүх идэвхтэй гишүүн илүүдэнэ, сүүлд нэмсэнээс нь эхлэн", () => {
    expect(excessMembers(rows, 0).map((r) => r.id)).toEqual(["d", "b", "a"])
  })

  test("хязгаарт багтвал илүүдэлгүй", () => {
    expect(excessMembers(rows, 4)).toEqual([])
  })
})
