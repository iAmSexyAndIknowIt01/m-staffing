"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { AlertCircle, Building2, Check, Loader2 } from "lucide-react"
import PasswordInput from "@/components/common/PasswordInput"
import { AuthBackdrop, stagger } from "@/components/auth/AuthMotion"
import { PASSWORD_MIN_LENGTH } from "@/lib/password"
import { TEAM_ACTIONS, VISIBLE_TEAM_MODULES, type TeamPermissions } from "@/lib/teamPermissions"

interface InviteInfo {
  companyName: string
  email: string
  fullName: string | null
  permissions: TeamPermissions
  hasAccount: boolean
}

const inputClass = (hasError: boolean) =>
  `w-full rounded-2xl border px-5 py-4 outline-none ${
    hasError ? "border-red-400 focus:border-red-500" : "border-orange-100 focus:border-orange-500"
  }`

function actionText(perms: TeamPermissions[keyof TeamPermissions]) {
  return TEAM_ACTIONS.filter((a) => perms[a])
    .map((a) => (a === "view" ? "харах" : a === "edit" ? "засах" : "үүсгэх"))
    .join(", ")
}

// Багийн гишүүний урилга: шинэ хүн нууц үгээ үүсгэнэ, бүртгэлтэй хүн одоогийн нууц үгээ оруулна
export default function TeamInviteForm({ token }: { token: string }) {
  const [info, setInfo] = useState<InviteInfo | null>(null)
  const [loadError, setLoadError] = useState<string | null>(token ? null : "Урилгын холбоос буруу байна.")
  const [fullName, setFullName] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [existing, setExisting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!token) return
    fetch(`/api/team-invite?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Урилгыг шалгаж чадсангүй.")
        setInfo(result)
        setExisting(result.hasAccount)
        setFullName(result.fullName ?? "")
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Сүлжээний алдаа гарлаа."))
  }, [token])

  const submit = async () => {
    setError(null)
    if (!password) return setError("Нууц үгээ оруулна уу.")
    if (!existing) {
      if (password.length < PASSWORD_MIN_LENGTH) return setError(`Нууц үг дор хаяж ${PASSWORD_MIN_LENGTH} тэмдэгт байна.`)
      if (password !== confirm) return setError("Нууц үг таарахгүй байна.")
    }
    setSaving(true)
    try {
      const res = await fetch("/api/team-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, fullName }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (result.needsExistingPassword && !existing) {
          setExisting(true)
          setPassword("")
        }
        throw new Error(result.message || "Алдаа гарлаа.")
      }
      window.location.href = result.redirect || "/dashboard"
    } catch (err) {
      setError(err instanceof Error ? err.message : "Сүлжээний алдаа гарлаа.")
      setSaving(false)
    }
  }

  return (
    <main className="relative min-h-screen flex items-center justify-center overflow-hidden px-4 sm:px-6 py-16">
      <AuthBackdrop />
      <Link
        href="/"
        className="auth-intro fixed top-4 left-4 sm:top-8 sm:left-8 z-20 glass rounded-full px-4 py-2 sm:px-6 sm:py-3 text-sm sm:text-base transition hover:-translate-y-1"
      >
        ← Нүүр хуудас
      </Link>

      <div className="auth-card glass relative z-10 w-full max-w-xl rounded-4xl p-6 sm:p-10">
        <p className="orange-text font-bold tracking-[6px] text-sm">MSTAFFING</p>

        {!info && !loadError && (
          <div className="flex items-center gap-2 py-16 justify-center text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin" /> Урилгыг шалгаж байна…
          </div>
        )}

        {loadError && (
          <div className="py-8 text-center">
            <AlertCircle className="mx-auto h-12 w-12 text-rose-400" />
            <h1 className="mt-4 text-2xl font-black">Урилга хүчингүй</h1>
            <p className="mt-2 text-gray-500">{loadError}</p>
            <Link href="/login" className="orange-btn mt-8 inline-flex">Нэвтрэх хуудас руу</Link>
          </div>
        )}

        {info && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <div style={stagger(100)} className="dash-in mt-6 flex items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-orange-100 text-orange-600">
                <Building2 className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-black leading-tight">{info.companyName}</h1>
                <p className="text-gray-500">таныг багтаа урьж байна</p>
              </div>
            </div>

            <div style={stagger(180)} className="dash-in mt-6 rounded-2xl border border-orange-100 bg-orange-50/60 p-4">
              <p className="text-sm font-semibold text-gray-700">Танд олгох эрх</p>
              <ul className="mt-2 space-y-1">
                {VISIBLE_TEAM_MODULES.filter((m) => info.permissions[m.key].view).map((m) => (
                  <li key={m.key} className="flex items-center gap-2 text-sm text-gray-600">
                    <Check className="h-4 w-4 shrink-0 text-orange-500" />
                    <span className="font-medium text-gray-800">{m.label}</span>
                    <span className="text-gray-500">· {actionText(info.permissions[m.key])}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div style={stagger(240)} className="dash-in mt-6">
              <label htmlFor="invite-email">Имэйл</label>
              <input id="invite-email" type="email" value={info.email} disabled className={`mt-3 ${inputClass(false)} bg-gray-50 text-gray-500`} />
            </div>

            {!existing && (
              <div style={stagger(300)} className="dash-in mt-5">
                <label htmlFor="invite-name">Таны нэр</label>
                <input
                  id="invite-name"
                  type="text"
                  maxLength={80}
                  autoComplete="name"
                  placeholder="Б. Сараа"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={`mt-3 ${inputClass(false)}`}
                />
              </div>
            )}

            <div style={stagger(360)} className="dash-in mt-5">
              <label htmlFor="invite-password">{existing ? "Таны одоогийн нууц үг" : "Нууц үг үүсгэх"}</label>
              <PasswordInput
                id="invite-password"
                autoComplete={existing ? "current-password" : "new-password"}
                placeholder="••••••••"
                wrapperClassName="mt-3"
                className={inputClass(!!error)}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {existing && (
                <p className="mt-2 text-sm text-gray-500">
                  Энэ имэйлээр MStaffing-д бүртгэл байгаа тул тэр бүртгэлийн нууц үгээр баталгаажуулна.{" "}
                  <Link href="/forgot-password" className="orange-text hover:underline">Нууц үгээ мартсан уу?</Link>
                </p>
              )}
            </div>

            {!existing && (
              <div style={stagger(420)} className="dash-in mt-5">
                <label htmlFor="invite-confirm">Нууц үг давтах</label>
                <PasswordInput
                  id="invite-confirm"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  wrapperClassName="mt-3"
                  className={inputClass(!!error && password !== confirm)}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
            )}

            {error && (
              <p role="alert" className="mt-5 rounded-xl border border-red-100 bg-red-50 p-3 text-sm font-medium text-red-600">
                {error}
              </p>
            )}

            <button type="submit" disabled={saving} className="btn-shine orange-btn w-full mt-8 disabled:opacity-50">
              {saving ? "Түр хүлээнэ үү..." : "Урилгыг хүлээн авч нэвтрэх"}
            </button>
            <p className="mt-4 text-center text-sm text-gray-500">
              Дараа нь <b>{info.email}</b> имэйлээрээ «Ажил олгогч» хэсгээс нэвтэрнэ.
            </p>
          </form>
        )}
      </div>
    </main>
  )
}
