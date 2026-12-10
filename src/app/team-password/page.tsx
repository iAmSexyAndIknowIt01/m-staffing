import type { Metadata } from "next"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { SESSION_COOKIE, getSession, revokeSessionToken } from "@/lib/session"
import { getCompanyName } from "@/lib/teamServer"
import TeamPasswordForm from "./TeamPasswordForm"

export const metadata: Metadata = {
  title: "Нууц үгээ тохируулах | MStaffing",
  robots: { index: false, follow: false },
}

async function handleLogout() {
  "use server"
  const cookieStore = await cookies()
  await revokeSessionToken(cookieStore.get(SESSION_COOKIE)?.value)
  cookieStore.delete(SESSION_COOKIE)
  redirect("/login?role=company")
}

// Багийн гишүүн нэг удаагийн нууц үгээр анх нэвтэрсний дараа өөрийн нууц үгийг тохируулах хуудас
export default async function TeamPasswordPage() {
  const session = await getSession()
  if (!session) redirect("/login?role=company")
  if (!session.memberId || !session.mustChangePassword) redirect("/dashboard")

  return (
    <TeamPasswordForm
      email={session.email}
      name={session.memberName ?? null}
      companyName={await getCompanyName(session.userId)}
      onLogout={handleLogout}
    />
  )
}
