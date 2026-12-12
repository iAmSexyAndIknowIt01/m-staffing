import { describe, expect, it } from "vitest"
import {
  apiRequirement,
  can,
  emptyPermissions,
  fullPermissions,
  hasAnyPermission,
  navAllowed,
  normalizePermissions,
  pageRequirement,
  satisfies,
} from "./teamPermissions"
import { togglePermission } from "@/components/settings/PermissionMatrix"

const viewOnlyJobs = normalizePermissions({ jobs: { view: true } })

describe("normalizePermissions", () => {
  it("засах/үүсгэх эрх нь харах эрхийг агуулна", () => {
    const p = normalizePermissions({ jobs: { edit: true }, applicants: { create: true } })
    expect(p.jobs).toEqual({ view: true, edit: true, create: false })
    expect(p.applicants).toEqual({ view: true, edit: false, create: true })
  })

  it("үл мэдэх модуль, буруу утгыг хаяна", () => {
    const p = normalizePermissions({ hacker: { view: true }, jobs: { view: "yes" }, profile: null })
    expect(p).toEqual(emptyPermissions())
    expect(normalizePermissions("nope")).toEqual(emptyPermissions())
  })

  it("модульд хамааралгүй үйлдлийг хасна (профайл үүсгэх, төлбөр засах)", () => {
    const p = normalizePermissions({ profile: { create: true }, billing: { edit: true } })
    expect(p.profile).toEqual({ view: false, edit: false, create: false })
    expect(p.billing).toEqual({ view: false, edit: false, create: false })
  })

  it("hasAnyPermission", () => {
    expect(hasAnyPermission(emptyPermissions())).toBe(false)
    expect(hasAnyPermission(viewOnlyJobs)).toBe(true)
  })
})

describe("can", () => {
  it("эзэн (null) бүх эрхтэй", () => {
    expect(can(null, "billing", "create")).toBe(true)
  })
  it("гишүүн зөвхөн олгосон эрхтэй", () => {
    expect(can(viewOnlyJobs, "jobs", "view")).toBe(true)
    expect(can(viewOnlyJobs, "jobs", "edit")).toBe(false)
    expect(can(viewOnlyJobs, "applicants", "view")).toBe(false)
  })
})

describe("apiRequirement + satisfies", () => {
  const allowed = (perms: ReturnType<typeof normalizePermissions>, path: string, method: string) =>
    satisfies(apiRequirement(path, method), perms)

  it("ажлын зар: харах, үүсгэх, засах тусдаа", () => {
    const creator = normalizePermissions({ jobs: { create: true } })
    expect(allowed(viewOnlyJobs, "/api/jobs", "GET")).toBe(true)
    expect(allowed(viewOnlyJobs, "/api/jobs", "POST")).toBe(false)
    expect(allowed(creator, "/api/jobs", "POST")).toBe(true)
    expect(allowed(creator, "/api/jobs/abc", "PUT")).toBe(false)
    expect(allowed(creator, "/api/jobs/abc/renew", "POST")).toBe(false)
    expect(allowed(normalizePermissions({ jobs: { edit: true } }), "/api/jobs/abc/renew", "POST")).toBe(true)
  })

  it("анкетын шат өөрчлөхөд засах эрх хэрэгтэй", () => {
    const viewer = normalizePermissions({ applicants: { view: true } })
    expect(allowed(viewer, "/api/company/jobrequest", "GET")).toBe(true)
    expect(allowed(viewer, "/api/company/jobrequest", "PUT")).toBe(false)
    expect(allowed(viewer, "/api/company/staffprofile", "GET")).toBe(true)
  })

  it("холбоо барих мэдээлэл нээх нь «Ажилтан хайх · үүсгэх»", () => {
    const viewer = normalizePermissions({ staffSearch: { view: true } })
    expect(allowed(viewer, "/api/company/searchStaff", "GET")).toBe(true)
    expect(allowed(viewer, "/api/company/searchStaff/contact", "POST")).toBe(false)
    expect(allowed(normalizePermissions({ staffSearch: { create: true } }), "/api/company/searchStaff/contact", "POST")).toBe(true)
  })

  it("гэрээ: ноорог нь үүсгэх, сунгалт нь засах эрх", () => {
    const creator = normalizePermissions({ employeeContracts: { create: true } })
    const editor = normalizePermissions({ employeeContracts: { edit: true } })
    expect(allowed(creator, "/api/company/employee-contracts/drafts/x", "DELETE")).toBe(true)
    expect(allowed(creator, "/api/company/employee-contracts/x/extend", "POST")).toBe(false)
    expect(allowed(editor, "/api/company/employee-contracts/x/extend", "POST")).toBe(true)
    expect(allowed(editor, "/api/company/employee-contracts/upload-url", "POST")).toBe(true)
    expect(allowed(creator, "/api/company/employee-contracts/upload-url", "POST")).toBe(true)
  })

  it("багийн удирдлага, имэйлийн тохиргоо зөвхөн эзэнд", () => {
    const all = fullPermissions()
    expect(allowed(all, "/api/company/team", "GET")).toBe(false)
    expect(allowed(all, "/api/company/team/x", "DELETE")).toBe(false)
    expect(allowed(all, "/api/settings/notifications", "PUT")).toBe(false)
    expect(satisfies(apiRequirement("/api/company/team", "POST"), null)).toBe(true)
  })

  it("жагсаалтад байхгүй компанийн API, method-ийг хаана", () => {
    const all = fullPermissions()
    expect(allowed(all, "/api/company/something-new", "GET")).toBe(false)
    expect(allowed(all, "/api/jobs", "DELETE")).toBe(false)
  })

  it("нийтлэг API-ууд нээлттэй", () => {
    const none = emptyPermissions()
    expect(allowed(none, "/api/company/dashboard", "GET")).toBe(true)
    expect(allowed(none, "/api/company/profile", "GET")).toBe(true)
    expect(allowed(none, "/api/company/profile", "PUT")).toBe(false)
    expect(allowed(none, "/api/locations", "GET")).toBe(true)
  })
})

describe("pageRequirement / navAllowed", () => {
  it("хуудсанд харах эрх шаардана", () => {
    expect(navAllowed("/dashboard/company/post-job", viewOnlyJobs)).toBe(true)
    expect(navAllowed("/dashboard/company/applicants", viewOnlyJobs)).toBe(false)
    expect(navAllowed("/dashboard/company/settings", viewOnlyJobs)).toBe(true)
    expect(navAllowed("/dashboard/company/billing", null)).toBe(true)
  })

  it("зар нэмэх, засах хуудас тусдаа эрхтэй", () => {
    expect(satisfies(pageRequirement("/dashboard/company/post-job/add"), viewOnlyJobs)).toBe(false)
    expect(satisfies(pageRequirement("/dashboard/company/post-job/edit/1"), viewOnlyJobs)).toBe(false)
    expect(satisfies(pageRequirement("/dashboard/company/post-job/1/applicants"), viewOnlyJobs)).toBe(false)
  })

  it("компанийн нийтийн профайл бүх гишүүнд нээлттэй", () => {
    expect(pageRequirement("/dashboard/company/profile/abc").kind).toBe("any")
    expect(pageRequirement("/dashboard/company/profile").kind).toBe("perm")
  })
})

describe("togglePermission", () => {
  it("засах сонговол харах автоматаар орно, харах хасвал бүгд хасагдана", () => {
    let p = togglePermission(emptyPermissions(), "jobs", "edit")
    expect(p.jobs).toEqual({ view: true, edit: true, create: false })
    p = togglePermission(p, "jobs", "create")
    p = togglePermission(p, "jobs", "view")
    expect(p.jobs).toEqual({ view: false, edit: false, create: false })
  })
})
