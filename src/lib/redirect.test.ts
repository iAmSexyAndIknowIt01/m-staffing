import { describe, expect, it } from "vitest"
import { loginPathFor, loginRoleFor, safeNextPath } from "./redirect"

describe("safeNextPath", () => {
  it("dashboard, admin доторх замыг зөвшөөрнө", () => {
    expect(safeNextPath("/dashboard/staff/jobs/123")).toBe("/dashboard/staff/jobs/123")
    expect(safeNextPath("/dashboard?tab=1")).toBe("/dashboard?tab=1")
    expect(safeNextPath("/admin/dashboard")).toBe("/admin/dashboard")
  })

  it("гадны болон бусад замыг татгалзана", () => {
    for (const bad of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "/login", "/dashboardx", "/dashboard\\..\\x", "javascript:alert(1)"]) {
      expect(safeNextPath(bad)).toBeNull()
    }
  })
})

describe("loginPathFor", () => {
  it("буцах хаягийг кодлож хавсаргана", () => {
    expect(loginPathFor("/dashboard/staff/jobs?q=a b")).toBe("/login?next=%2Fdashboard%2Fstaff%2Fjobs%3Fq%3Da%20b")
  })

  it("үндсэн самбар эсвэл хүчингүй замд next нэмэхгүй", () => {
    expect(loginPathFor("/dashboard")).toBe("/login")
    expect(loginPathFor("//evil.com")).toBe("/login")
  })
})

describe("loginRoleFor", () => {
  it("ажил олгогчийн хэсэг рүү буцах бол ажил олгогчоор нээнэ", () => {
    expect(loginRoleFor("/dashboard/company/search-staff")).toBe("company")
    expect(loginRoleFor("/dashboard/company?x=1")).toBe("company")
  })
  it("бусад бүх тохиолдолд ажилтнаар нээнэ", () => {
    for (const next of [null, "", "/dashboard", "/dashboard/staff/jobs", "/dashboard/companyx", "//evil.com/dashboard/company"]) {
      expect(loginRoleFor(next)).toBe("staff")
    }
  })
})
