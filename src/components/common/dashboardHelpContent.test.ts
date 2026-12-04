import { describe, expect, it } from "vitest"
import { getDashboardHelp } from "./dashboardHelpContent"

describe("getDashboardHelp", () => {
  it("хуудас бүрт тохирох заавар сонгоно", () => {
    expect(getDashboardHelp("/dashboard", "company").title).toBe("Хянах самбар")
    expect(getDashboardHelp("/dashboard/company/search-staff", "company").title).toBe("Ажилтан хайх хуудас")
    expect(getDashboardHelp("/dashboard/company/search-staff/profile", "company").title).toBe("Ажилтны профайл")
    expect(getDashboardHelp("/dashboard/company/post-job/add", "company").title).toBe("Шинэ зар нэмэх")
    expect(getDashboardHelp("/dashboard/company/post-job/abc/applicants", "company").title).toBe("Зарын анкетууд")
    expect(getDashboardHelp("/dashboard/company/post-job", "company").title).toBe("Ажлын байрны зарууд")
    expect(getDashboardHelp("/dashboard/staff/employee-contracts/5", "staff").title).toBe("Миний гэрээ")
    expect(getDashboardHelp("/dashboard/staff/jobs/123", "staff").title).toBe("Ажлын байрууд")
    expect(getDashboardHelp("/dashboard/support", "staff").title).toBe("Тусламж ба дэмжлэг")
  })

  it("эрхээс хамаарч өөр заавар гаргана", () => {
    expect(getDashboardHelp("/dashboard/staff/jobs", "company").title).toBe("Заавар")
    expect(getDashboardHelp("/dashboard/company/billing", "staff").title).toBe("Заавар")
  })

  it("тохирох заавар байхгүй бол ерөнхий заавар гаргана", () => {
    expect(getDashboardHelp("/dashboard/terms", "company").title).toBe("Заавар")
    expect(getDashboardHelp("/dashboard/company/search-staffx", "company").title).toBe("Заавар")
  })
})
