import TeamInviteForm from "./TeamInviteForm"

export default async function TeamInvitePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams
  return <TeamInviteForm token={typeof token === "string" ? token : ""} />
}
