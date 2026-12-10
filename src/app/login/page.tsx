import { loginRoleFor } from "@/lib/redirect"
import LoginForm from "./LoginForm"

// ?next=/dashboard/company/... (жишээ нь landing-ийн «Ажилтан хайх» товч) эсвэл ?role=company
// (багийн гишүүний урилгын имэйл) бол ажил олгогчийн switch сонгогдсон байдлаар нээнэ.
// Серверт тодорхойлдог тул эхлээд ажилтнаар гарч анивчихгүй.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; role?: string | string[] }>
}) {
  const { next, role } = await searchParams
  const initialRole = role === "company" ? "company" : loginRoleFor(typeof next === "string" ? next : null)
  return <LoginForm initialRole={initialRole} />
}
