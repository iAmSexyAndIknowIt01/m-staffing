import SettingsPage from "@/components/settings/SettingsPage"
import TeamSection from "@/components/settings/TeamSection"
import MemberAccessPanel from "@/components/settings/MemberAccessPanel"
import { getSession } from "@/lib/session"

export default async function CompanySettingsPage() {
  const session = await getSession()

  // Багийн гишүүн: имэйлийн тохиргоо, багийн удирдлага нь эзэнд хамаарна — өөрийн эрхээ л харна
  if (session?.memberId && session.permissions) {
    return <MemberAccessPanel email={session.email} name={session.memberName ?? null} permissions={session.permissions} />
  }

  return (
    <SettingsPage role="company">
      <TeamSection />
    </SettingsPage>
  )
}
