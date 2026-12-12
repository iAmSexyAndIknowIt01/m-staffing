"use client"

import { useState } from "react"
import { CheckCircle2, Circle, KeyRound, LogOut } from "lucide-react"
import PasswordInput from "@/components/common/PasswordInput"
import { AuthBackdrop, stagger } from "@/components/auth/AuthMotion"
import { getPasswordStrength, validateNewPassword } from "@/lib/password"

const STRENGTH_STYLES = ["", "bg-red-500", "bg-amber-500", "bg-lime-500", "bg-emerald-500"]
const STRENGTH_TEXT = ["", "text-red-500", "text-amber-600", "text-lime-600", "text-emerald-600"]

const inputClass = (hasError: boolean) =>
  `w-full rounded-2xl border px-5 py-4 outline-none ${
    hasError ? "border-red-400 focus:border-red-500" : "border-orange-100 focus:border-orange-500"
  }`

export default function TeamPasswordForm({
  email,
  name,
  companyName,
  onLogout,
}: {
  email: string
  name: string | null
  companyName: string
  onLogout: () => Promise<void>
}) {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const strength = getPasswordStrength(password)

  const submit = async () => {
    setError(null)
    const invalid = validateNewPassword(password)
    if (invalid) return setError(invalid)
    if (password !== confirm) return setError("Нууц үг таарахгүй байна.")
    setSaving(true)
    try {
      const res = await fetch("/api/auth/team-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.message || "Алдаа гарлаа.")
      window.location.href = result.redirect || "/dashboard"
    } catch (err) {
      setError(err instanceof Error ? err.message : "Сүлжээний алдаа гарлаа.")
      setSaving(false)
    }
  }

  return (
    <main className="relative min-h-screen flex items-center justify-center overflow-hidden px-4 sm:px-6 py-16">
      <AuthBackdrop />
      <div className="auth-card glass relative z-10 w-full max-w-xl rounded-4xl p-6 sm:p-10">
        <p className="orange-text font-bold tracking-[6px] text-sm">MSTAFFING</p>

        <div style={stagger(100)} className="dash-in mt-6 flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-orange-100 text-orange-600">
            <KeyRound className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black leading-tight">Өөрийн нууц үгээ тохируулна уу</h1>
            <p className="text-gray-500">
              {name ? `${name}, ` : ""}
              <b className="text-gray-700">{companyName}</b>-ийн багт тавтай морил!
            </p>
          </div>
        </div>

        <p style={stagger(160)} className="dash-in mt-6 rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-sm text-gray-600">
          Та нэг удаагийн нууц үгээр нэвтэрлээ. Аюулгүй байдлын үүднээс зөвхөн өөрийн мэдэх шинэ нууц үг
          тохируулсны дараа системийг ашиглах боломжтой. Дараа нь <b>{email}</b> болон шинэ нууц үгээрээ
          «Ажил олгогч» хэсгээс нэвтэрнэ.
        </p>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div style={stagger(220)} className="dash-in mt-6">
            <label htmlFor="team-password">Шинэ нууц үг</label>
            <PasswordInput
              id="team-password"
              autoComplete="new-password"
              placeholder="••••••••"
              wrapperClassName="mt-3"
              className={inputClass(!!error && !!validateNewPassword(password))}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="team-password-msg"
            />
            <div id="team-password-msg" className="mt-3" aria-live="polite">
              <div className="flex items-center gap-3">
                <div className="flex-1 grid grid-cols-4 gap-1.5" aria-hidden="true">
                  {[1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-colors ${i <= strength.score ? STRENGTH_STYLES[strength.score] : "bg-gray-200"}`}
                    />
                  ))}
                </div>
                <span className={`w-16 text-right text-xs font-semibold ${STRENGTH_TEXT[strength.score] || "text-gray-400"}`}>
                  {strength.label || "Чанар"}
                </span>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {strength.checks.map((check) => (
                  <li key={check.id} className={`inline-flex items-center gap-1 ${check.ok ? "text-emerald-600" : "text-gray-400"}`}>
                    {check.ok ? <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Circle className="w-3.5 h-3.5" aria-hidden="true" />}
                    {check.label}
                    <span className="sr-only">{check.ok ? " — хангасан" : " — хангаагүй"}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div style={stagger(280)} className="dash-in mt-5">
            <label htmlFor="team-password-confirm">Нууц үг давтах</label>
            <PasswordInput
              id="team-password-confirm"
              autoComplete="new-password"
              placeholder="••••••••"
              wrapperClassName="mt-3"
              className={inputClass(!!error && password !== confirm)}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-xl border border-red-100 bg-red-50 p-3 text-sm font-medium text-red-600">
              {error}
            </p>
          )}

          <button type="submit" disabled={saving} className="btn-shine orange-btn w-full mt-8 disabled:opacity-50">
            {saving ? "Түр хүлээнэ үү..." : "Нууц үгээ хадгалаад үргэлжлүүлэх"}
          </button>
        </form>

        <form action={onLogout} className="mt-5 flex justify-center">
          <button type="submit" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700">
            <LogOut className="h-4 w-4" /> Гарах
          </button>
        </form>
      </div>
    </main>
  )
}
