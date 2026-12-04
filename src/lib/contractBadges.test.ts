import { describe, expect, it } from "vitest"
import { badgeDef, badgeSlots, contractPeriods, countBadges, openBadgeCount, parseBadgeGrant } from "./contractBadges"

const ext = (previous_end_date: string, new_end_date: string) => ({ id: previous_end_date, previous_end_date, new_end_date, note: null, files: [], created_at: "" })

// 2026 онд эхэлж, 2 удаа сунгасан гэрээ
const TWICE = {
  start_date: "2026-01-01",
  end_date: "2027-06-30",
  extensions: [ext("2026-06-30", "2026-12-31"), ext("2026-12-31", "2027-06-30")],
}

describe("contractPeriods", () => {
  it("анхны хугацаа ба сунгалт бүрийг тусдаа үе болгоно", () => {
    expect(contractPeriods(TWICE)).toEqual([
      { period: 0, start: "2026-01-01", end: "2026-06-30" },
      { period: 1, start: "2026-07-01", end: "2026-12-31" },
      { period: 2, start: "2027-01-01", end: "2027-06-30" },
    ])
  })
  it("хугацаагүй гэрээ нэг үетэй, дуусах огноогүй", () => {
    expect(contractPeriods({ start_date: "2026-01-01", end_date: null })).toEqual([{ period: 0, start: "2026-01-01", end: null }])
  })
})

describe("badgeSlots", () => {
  it("2 удаа сунгасан, сүүлийн сунгалт явж байгаа бол 2 badge өгөх эрхтэй", () => {
    const slots = badgeSlots(TWICE, [], "2027-02-01")
    expect(slots.map((s) => s.ended)).toEqual([true, true, false])
    expect(openBadgeCount(slots)).toBe(2)
  })
  it("дуусах өдөртөө биш, маргаашаас нь өгнө", () => {
    const c = { start_date: "2026-01-01", end_date: "2026-06-30" }
    expect(openBadgeCount(badgeSlots(c, [], "2026-06-30"))).toBe(0)
    expect(openBadgeCount(badgeSlots(c, [], "2026-07-01"))).toBe(1)
  })
  it("өгсөн үеийг тооцохгүй, хугацаагүй гэрээнд эрх үүсэхгүй", () => {
    const slots = badgeSlots(TWICE, [{ period: 0, badge: "punctual", created_at: "" }], "2027-12-01")
    expect(openBadgeCount(slots)).toBe(2)
    expect(openBadgeCount(badgeSlots({ start_date: "2020-01-01", end_date: null }, [], "2027-01-01"))).toBe(0)
  })
})

describe("parseBadgeGrant", () => {
  const slots = badgeSlots(TWICE, [{ period: 0, badge: "punctual", created_at: "" }], "2027-02-01")
  it("дууссан, өгөөгүй үед зөв badge-ийг хүлээж авна", () => {
    expect(parseBadgeGrant({ period: 1, badge: "positive" }, "company", slots)).toEqual({ ok: true, data: { period: 1, badge: "positive" } })
    expect(parseBadgeGrant({ period: 1, badge: "fair_pay" }, "staff", slots).ok).toBe(true)
  })
  it("буруу хүсэлтийг хүлээж авахгүй", () => {
    expect(parseBadgeGrant({ period: 0, badge: "positive" }, "company", slots).ok).toBe(false) // өгсөн
    expect(parseBadgeGrant({ period: 2, badge: "positive" }, "company", slots).ok).toBe(false) // дуусаагүй
    expect(parseBadgeGrant({ period: 9, badge: "positive" }, "company", slots).ok).toBe(false)
    expect(parseBadgeGrant({ period: 1, badge: "fair_pay" }, "company", slots).ok).toBe(false) // компанийн badge-ийг ажилтанд өгөхгүй
    expect(parseBadgeGrant({ period: 1, badge: "toString" }, "company", slots).ok).toBe(false)
    expect(parseBadgeGrant({ period: "1", badge: "positive" }, "company", slots).ok).toBe(false)
  })
})

describe("countBadges", () => {
  it("тоолж, олноос нь эрэмбэлж, мэдэгдэхгүйг алгасна", () => {
    const rows = [{ badge: "positive" }, { badge: "punctual" }, { badge: "positive" }, { badge: "unknown" }]
    expect(countBadges(rows, "company")).toEqual([
      { badge: "positive", count: 2, source: "company" },
      { badge: "punctual", count: 1, source: "company" },
    ])
    expect(badgeDef("staff", "positive")).toBeNull()
  })
  it("системийн badge-ийг тусад нь танина", () => {
    expect(countBadges([{ badge: "first_job_search" }, { badge: "punctual" }], "system")).toEqual([
      { badge: "first_job_search", count: 1, source: "system" },
    ])
    expect(badgeDef("system", "first_staff_search")?.label).toBe("Анхны алхам")
    expect(badgeDef("company", "first_job_search")).toBeNull()
  })
})
