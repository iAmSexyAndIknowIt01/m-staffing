import { loginRoleFor } from "@/lib/redirect"
import LoginForm from "./LoginForm"

// ?next=/dashboard/company/... (жишээ нь landing-ийн «Ажилтан хайх» товч) бол ажил олгогчийн
// switch сонгогдсон байдлаар нээнэ. Серверт тодорхойлдог тул эхлээд ажилтнаар гарч анивчихгүй.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams
  return <LoginForm initialRole={loginRoleFor(typeof next === "string" ? next : null)} />
}
