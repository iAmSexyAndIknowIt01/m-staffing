import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { SESSION_COOKIE, loadMemberAccess, verifySessionToken, type Session } from "@/lib/session"
import { apiRequirement, pageRequirement, satisfies } from "@/lib/teamPermissions"
import { CONTRACTS_ENABLED } from "@/lib/features"
import { loginPathFor } from "@/lib/redirect"

import { foreignRoleSection } from "@/lib/rolePaths"

const CONTRACT_PATH = /^\/dashboard\/(company|staff)\/contracts(\/|$)/

// Компанийн багийн гишүүний эрхийг DB-ээс (хүсэлт бүрт) шалгана.
// Гишүүнчлэл идэвхгүй бол false — session-ийг getSession() мөн хүчингүй гэж үзнэ.
// Түр нууц үгтэй гишүүн өөрийн нууц үгээ тохируулах хүртэл ямар ч модуль ашиглахгүй.
async function memberAccess(session: Session) {
  try {
    return await loadMemberAccess(session.userId, session.memberId!)
  } catch (err) {
    console.error("TEAM_PERMISSION_CHECK_ERROR:", err)
    return null
  }
}

const TEAM_PASSWORD_PATH = "/team-password"
const PASSWORD_FIRST_MESSAGE = "Эхлээд түр нууц үгээ өөрийн нууц үгээр солино уу."

const FORBIDDEN_MESSAGE = "Танд энэ үйлдлийг хийх эрх олгогдоогүй байна. Компанийн эзэнд хандана уу."

// Нэвтрээгүй хэрэглэгчийг dashboard, admin хуудас руу оруулахгүй.
// Эрхийн нарийн шалгалтыг API болон layout тус бүр өөрөө хийнэ.
// Компанийн багийн гишүүний модуль тус бүрийн (харах/засах/үүсгэх) эрхийг энд төвлөрүүлж шалгана.
export async function proxy(request: NextRequest) {
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)
  const { pathname } = request.nextUrl

  // API: нэвтрэлт, role-ийг route өөрөө шалгана. Энд зөвхөн багийн гишүүний эрхийг хязгаарлана.
  if (pathname.startsWith("/api/")) {
    if (!session?.memberId) return NextResponse.next()
    const access = await memberAccess(session)
    if (access?.mustChangePassword) {
      return NextResponse.json({ error: PASSWORD_FIRST_MESSAGE, message: PASSWORD_FIRST_MESSAGE }, { status: 403 })
    }
    const allowed = !!access && satisfies(apiRequirement(pathname, request.method), access.permissions)
    return allowed
      ? NextResponse.next()
      : NextResponse.json({ error: FORBIDDEN_MESSAGE, message: FORBIDDEN_MESSAGE }, { status: 403 })
  }

  // Нүүр хуудас: нэвтэрсэн хэрэглэгчийг өөрийн самбар руу шууд шилжүүлнэ
  // (/dashboard нь ажил олгогчид компанийн, ажил хайгчид ажил хайгчийн самбарыг харуулна).
  // Зочин бол landing-ийг хэвээр үзүүлнэ.
  if (request.nextUrl.pathname === "/") {
    if (!session) return NextResponse.next()
    return NextResponse.redirect(new URL(session.isAdmin ? "/admin/dashboard" : "/dashboard", request.url))
  }

  if (!session) {
    // Нэвтэрсний дараа анх очих гэсэн хуудас руугаа буцна
    const { pathname, search } = request.nextUrl
    return NextResponse.redirect(new URL(loginPathFor(pathname + search), request.url))
  }

  if (request.nextUrl.pathname.startsWith("/admin") && !session.isAdmin) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  // Өөр төрлийн бүртгэлийн хэсэгт (ж: ажил олгогч «Ажил хайх») орвол өөрийн самбар руу шилжүүлж,
  // яагаад шилжсэнийг тайлбарлах мэдэгдэл харуулна (dashboard-ын RoleNotice)
  // (компанийн нийтийн профайл зэрэг хоёуланд нь нээлттэй хуудсыг rolePaths.ts-д тодорхойлсон)
  const foreign = foreignRoleSection(request.nextUrl.pathname, session.role)
  if (foreign) {
    const url = new URL("/dashboard", request.url)
    url.searchParams.set("notice", foreign === "staff" ? "staff-only" : "company-only")
    return NextResponse.redirect(url)
  }

  // Багийн гишүүн: түр нууц үгээ солиогүй бол нууц үг тохируулах хуудас руу;
  // эрхгүй хэсэгт орвол самбар руу шилжүүлж мэдэгдэл харуулна
  if (session.memberId && pathname.startsWith("/dashboard")) {
    const access = await memberAccess(session)
    if (access?.mustChangePassword) {
      return NextResponse.redirect(new URL(TEAM_PASSWORD_PATH, request.url))
    }
    const requirement = pathname.startsWith("/dashboard/company/") ? pageRequirement(pathname) : null
    if (requirement && requirement.kind !== "any" && !(access && satisfies(requirement, access.permissions))) {
      const url = new URL("/dashboard", request.url)
      url.searchParams.set("notice", "no-permission")
      return NextResponse.redirect(url)
    }
  }

  // Гэрээний функц түр нуугдсан үед хуудсанд шууд хандахыг хаана.
  if (!CONTRACTS_ENABLED && CONTRACT_PATH.test(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/",
    "/dashboard/:path*",
    "/admin/:path*",
    // Багийн гишүүний эрх шалгах API-ууд
    "/api/company/:path*",
    "/api/jobs/:path*",
    "/api/jobs",
    "/api/upload",
    "/api/settings/:path*",
  ],
}
