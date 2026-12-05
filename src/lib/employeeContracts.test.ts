import { describe, expect, it } from "vitest"
import { addMonths, ageOn, contractProgress, getContractStatus, initials, isDraftEmpty, isOwnContractPath, isValidDate, originalEndDate, parseDraft, parseEmployeeContract, parseExtension, progressLabel } from "./employeeContracts"

const COMPANY = "b706fa87-9896-4fd4-a6a6-e1fc2d8717ac"
const FILE = { path: `${COMPANY}/0f8fad5b-d9cb-469f-a165-70867728950e.jpg`, name: "page1.jpg", type: "image/jpeg", size: 1000 }
const VALID = {
  employee_name: " Бат Болд ",
  gender: "male",
  birth_date: "1995-04-12",
  position: "Бариста",
  start_date: "2026-01-01",
  end_date: "2026-12-31",
  note: "",
  files: [FILE],
}

describe("parseEmployeeContract", () => {
  it("зөв мэдээллийг цэвэрлэж буцаана", () => {
    const result = parseEmployeeContract(VALID, COMPANY, "2026-06-01")
    expect(result).toMatchObject({ ok: true, data: { employee_name: "Бат Болд", note: null, end_date: "2026-12-31" } })
  })

  it("дуусах огноо хоосон бол хугацаагүй гэрээ", () => {
    expect(parseEmployeeContract({ ...VALID, end_date: "" }, COMPANY, "2026-06-01")).toMatchObject({ ok: true, data: { end_date: null } })
  })

  it("дутуу, буруу утгыг хүлээж авахгүй", () => {
    const bad = (patch: object) => parseEmployeeContract({ ...VALID, ...patch }, COMPANY, "2026-06-01").ok
    expect(bad({ employee_name: " " })).toBe(false)
    expect(bad({ gender: "x" })).toBe(false)
    expect(bad({ birth_date: "2027-01-01" })).toBe(false)
    expect(bad({ birth_date: "1995-02-30" })).toBe(false)
    expect(bad({ end_date: "2025-12-31" })).toBe(false)
    expect(bad({ files: [] })).toBe(false)
    expect(bad({ employee_email: "bold@" })).toBe(false)
    expect(bad({ employee_email: 5 })).toBe(false)
  })

  it("ажилтны имэйлийг жижиг үсэг болгож, хоосныг null болгоно", () => {
    const parse = (employee_email: unknown) => parseEmployeeContract({ ...VALID, employee_email }, COMPANY, "2026-06-01")
    expect(parse(" Bold.B@Mail.MN ")).toMatchObject({ ok: true, data: { employee_email: "bold.b@mail.mn" } })
    expect(parse("")).toMatchObject({ ok: true, data: { employee_email: null } })
    expect(parse(undefined)).toMatchObject({ ok: true, data: { employee_email: null } })
  })

  it("өөр компанийн эсвэл гадны файлын замыг хүлээж авахгүй", () => {
    const bad = (path: string) => parseEmployeeContract({ ...VALID, files: [{ ...FILE, path }] }, COMPANY, "2026-06-01").ok
    expect(bad(`00000000-0000-0000-0000-000000000000/0f8fad5b-d9cb-469f-a165-70867728950e.jpg`)).toBe(false)
    expect(bad(`${COMPANY}/../x.jpg`)).toBe(false)
    expect(bad(`${COMPANY}/0f8fad5b-d9cb-469f-a165-70867728950e.pdf`)).toBe(false) // төрөлтэй таарахгүй
  })
})

describe("getContractStatus", () => {
  it("огнооноос хамаарч төлөвийг тооцно", () => {
    expect(getContractStatus({ start_date: "2026-07-01", end_date: null }, "2026-06-01")).toBe("upcoming")
    expect(getContractStatus({ start_date: "2026-01-01", end_date: null }, "2026-06-01")).toBe("active")
    expect(getContractStatus({ start_date: "2026-01-01", end_date: "2026-06-20" }, "2026-06-01")).toBe("expiring")
    expect(getContractStatus({ start_date: "2026-01-01", end_date: "2026-12-31" }, "2026-06-01")).toBe("active")
    expect(getContractStatus({ start_date: "2026-01-01", end_date: "2026-05-31" }, "2026-06-01")).toBe("expired")
  })
})

describe("хугацааны явц", () => {
  it("үлдсэн хоног, хувийг тооцно", () => {
    const c = { start_date: "2026-01-01", end_date: "2026-01-11" }
    expect(contractProgress(c, "2026-01-06")).toMatchObject({ percent: 50, daysLeft: 5 })
    expect(progressLabel(c, "2026-01-06")).toBe("5 хоног үлдсэн")
    expect(progressLabel(c, "2026-01-14")).toBe("3 хоногийн өмнө дууссан")
    expect(progressLabel(c, "2025-12-30")).toBe("2 хоногийн дараа эхэлнэ")
    expect(progressLabel({ start_date: "2026-01-01", end_date: null }, "2026-02-01")).toBe("Хугацаагүй")
  })

  it("сар нэмэхэд өмнөх өдрөөр дуусна", () => {
    expect(addMonths("2026-01-15", 3)).toBe("2026-04-14")
    expect(addMonths("2026-01-01", 12)).toBe("2026-12-31")
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-27")
  })

  it("нэрийн эхний үсэг", () => {
    expect(initials("Батын Болд")).toBe("ББ")
    expect(initials("Сараа")).toBe("СА")
  })
})

describe("туслах функцүүд", () => {
  it("огноо, нас, файлын зам", () => {
    expect(isValidDate("2026-02-28")).toBe(true)
    expect(isValidDate("2026-02-29")).toBe(false)
    expect(ageOn("1995-06-02", "2026-06-01")).toBe(30)
    expect(ageOn("1995-06-01", "2026-06-01")).toBe(31)
    expect(isOwnContractPath(FILE.path, COMPANY)).toBe(true)
  })
})

describe("parseExtension", () => {
  const contract = { end_date: "2026-12-31", extensions: [] }
  it("шинэ огноо хуучнаас хойш байх ёстой", () => {
    expect(parseExtension({ new_end_date: "2027-06-30" }, contract, COMPANY)).toMatchObject({ ok: true, data: { new_end_date: "2027-06-30", files: [] } })
    expect(parseExtension({ new_end_date: "2026-12-31" }, contract, COMPANY).ok).toBe(false)
    expect(parseExtension({ new_end_date: "2027-02-30" }, contract, COMPANY).ok).toBe(false)
  })
  it("хугацаагүй гэрээг сунгахгүй, өөр компанийн файлыг хүлээж авахгүй", () => {
    expect(parseExtension({ new_end_date: "2027-06-30" }, { end_date: null }, COMPANY).ok).toBe(false)
    const foreign = { ...FILE, path: "00000000-0000-0000-0000-000000000000/0f8fad5b-d9cb-469f-a165-70867728950e.jpg" }
    expect(parseExtension({ new_end_date: "2027-06-30", files: [foreign] }, contract, COMPANY).ok).toBe(false)
  })
  it("анхны дуусах огноо", () => {
    const ext = { id: "x", previous_end_date: "2026-12-31", new_end_date: "2027-06-30", note: null, files: [], created_at: "" }
    expect(originalEndDate({ end_date: "2027-06-30", extensions: [ext] })).toBe("2026-12-31")
    expect(originalEndDate({ end_date: "2026-12-31" })).toBe("2026-12-31")
  })
})

describe("parseDraft", () => {
  it("дутуу ноорогийг хүлээж авна", () => {
    const r = parseDraft({ values: { employee_name: "Бат", gender: "x" }, indefinite: true, files: [FILE] }, COMPANY)
    expect(r).toMatchObject({ ok: true, data: { values: { employee_name: "Бат", gender: "", position: "" }, indefinite: true } })
    if (r.ok) expect(isDraftEmpty(r.data)).toBe(false)
  })
  it("хоосон ноорог, буруу файл", () => {
    const r = parseDraft({ values: { employee_name: "  " } }, COMPANY)
    expect(r.ok && isDraftEmpty(r.data)).toBe(true)
    expect(parseDraft({ files: [{ ...FILE, path: "../x.jpg" }] }, COMPANY).ok).toBe(false)
    expect(parseDraft({ values: { note: "x".repeat(2001) } }, COMPANY).ok).toBe(false)
  })
})
