"use client"

import { useEffect, useState, type FormEvent } from "react"
import { createPortal } from "react-dom"
import {
  AlertCircle,
  Check,
  Loader2,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react"
import { showAlert, showConfirm } from "@/components/common/AppDialog"
import { TEAM_ACTIONS, VISIBLE_TEAM_MODULES as VISIBLE_MODULES, emptyPermissions, hasAnyPermission, type TeamPermissions } from "@/lib/teamPermissions"
import PermissionMatrix from "./PermissionMatrix"

type MemberStatus = "invited" | "active" | "disabled"

export interface TeamMember {
  id: string
  email: string
  fullName: string | null
  permissions: TeamPermissions
  status: MemberStatus
  inviteExpired: boolean
  invitedAt: string
  joinedAt: string | null
}

function statusBadge(m: TeamMember) {
  if (m.status === "active") return { label: "Идэвхтэй", cls: "bg-emerald-50 text-emerald-700 border-emerald-100" }
  if (m.status === "disabled") return { label: "Түр хаасан", cls: "bg-slate-100 text-slate-600 border-slate-200" }
  if (m.inviteExpired) return { label: "Урилгын хугацаа дууссан", cls: "bg-rose-50 text-rose-700 border-rose-100" }
  return { label: "Урилга илгээсэн", cls: "bg-amber-50 text-amber-700 border-amber-100" }
}

// Гишүүний эрхийг товч chip-ээр: «Ажлын зар · Х З Ү»
function PermissionChips({ perms }: { perms: TeamPermissions }) {
  const modules = VISIBLE_MODULES.filter((m) => perms[m.key].view)
  if (!modules.length) return <span className="text-xs text-slate-400">Эрх олгоогүй</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {modules.map((m) => {
        const extra = TEAM_ACTIONS.filter((a) => a !== "view" && perms[m.key][a])
        return (
          <span key={m.key} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
            {m.label}
            <span className="text-slate-400">
              ·{" "}
              {extra.length === 0
                ? "харах"
                : extra.map((a) => (a === "edit" ? "засах" : "үүсгэх")).join(", ")}
            </span>
          </span>
        )
      })}
    </div>
  )
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// Урилгын холбоосыг харуулж хуулах боломж (имэйл очоогүй үед гараар дамжуулна)
async function announceInvite(email: string, url: string | null, emailSent: boolean) {
  const base = emailSent
    ? `${email} хаяг руу урилга илгээлээ. Гишүүн имэйл дэх холбоосоор орж нууц үгээ үүсгээд «Ажил олгогч» хэсгээс нэвтэрнэ.`
    : `Урилга үүссэн ч имэйл илгээхэд алдаа гарлаа.`
  if (url && (await copyText(url))) {
    await showAlert(`${base}\n\nУрилгын холбоосыг хуулж авлаа — шаардлагатай бол гишүүндээ шууд дамжуулж болно (7 хоног хүчинтэй).`, {
      title: "Урилга бэлэн",
      tone: emailSent ? "success" : "warning",
    })
  } else {
    await showAlert(url ? `${base}\n\nУрилгын холбоос: ${url}` : base, { title: "Урилга бэлэн", tone: emailSent ? "success" : "warning" })
  }
}

export default function TeamSection() {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [max, setMax] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ mode: "invite" } | { mode: "edit"; member: TeamMember } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)

  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetch("/api/company/team", { cache: "no-store" })
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Багийн гишүүдийг ачаалж чадсангүй.")
        return result
      })
      .then((result) => {
        if (cancelled) return
        setMembers(result.members)
        setMax(result.max)
        setError(null)
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Сүлжээний алдаа гарлаа."))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    if (!menuId) return
    const close = () => setMenuId(null)
    document.addEventListener("click", close)
    return () => document.removeEventListener("click", close)
  }, [menuId])

  const replace = (m: TeamMember) => setMembers((list) => list.map((x) => (x.id === m.id ? m : x)))

  const request = async (id: string, init: RequestInit) => {
    setBusyId(id)
    try {
      const res = await fetch(`/api/company/team/${id}`, init)
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || "Алдаа гарлаа.")
      return result
    } catch (err) {
      await showAlert(err instanceof Error ? err.message : "Алдаа гарлаа.", { tone: "error" })
      return null
    } finally {
      setBusyId(null)
    }
  }

  const resend = async (m: TeamMember) => {
    const result = await request(m.id, { method: "POST" })
    if (!result) return
    replace(result.member)
    await announceInvite(m.email, result.inviteUrl, result.emailSent)
  }

  const setStatus = async (m: TeamMember, status: "active" | "disabled") => {
    if (
      status === "disabled" &&
      !(await showConfirm("Түр хаасан гишүүн системд нэвтрэх боломжгүй болно. Дараа нь дахин идэвхжүүлж болно.", {
        title: "Гишүүнийг түр хаах уу?",
        confirmLabel: "Түр хаах",
        subject: { name: m.fullName || m.email, details: m.fullName ? [m.email] : undefined },
      }))
    )
      return
    const result = await request(m.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    })
    if (result) replace(result.member)
  }

  const remove = async (m: TeamMember) => {
    const ok = await showConfirm(
      m.status === "invited"
        ? "Урилгын холбоос хүчингүй болно."
        : "Гишүүн компанийн мэдээлэлд хандах эрхээ шууд алдана. Түүний хувийн нэвтрэх бүртгэл устахгүй.",
      {
        title: m.status === "invited" ? "Урилгыг цуцлах уу?" : "Гишүүнийг багаас хасах уу?",
        confirmLabel: m.status === "invited" ? "Цуцлах" : "Хасах",
        danger: true,
        subject: { name: m.fullName || m.email, details: m.fullName ? [m.email] : undefined },
      }
    )
    if (!ok) return
    const result = await request(m.id, { method: "DELETE" })
    if (result) setMembers((list) => list.filter((x) => x.id !== m.id))
  }

  return (
    <section aria-labelledby="team-title" className="bg-white border border-gray-100 rounded-3xl shadow-sm overflow-hidden">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-5 border-b border-gray-100">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="team-title" className="font-semibold text-gray-900">Багийн гишүүд</h2>
            <p className="text-sm text-gray-500">
              Хамт ажиллагсдаа урьж, модуль тус бүр дээр харах, засах, шинээр үүсгэх эрх олгоно. Гишүүн өөрийн имэйл, нууц
              үгээр нэвтэрнэ.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDialog({ mode: "invite" })}
          disabled={loading || members.length >= max}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-500/20 transition hover:bg-orange-600 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" /> Гишүүн урих
        </button>
      </header>

      {loading ? (
        <div className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Ачаалж байна…
        </div>
      ) : error ? (
        <div className="m-5 flex items-center gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm font-medium text-rose-600">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          <button type="button" onClick={() => { setLoading(true); setReloadKey((k) => k + 1) }} className="ml-auto font-semibold underline">
            Дахин оролдох
          </button>
        </div>
      ) : members.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-orange-300" />
          <p className="mt-3 font-semibold text-gray-800">Одоогоор багийн гишүүн алга</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
            HR, менежер зэрэг хамт ажиллагсдаа урьж, зар нийтлэх, анкет хянах ажлаа хуваарилаарай. Нэг имэйл, нууц үгээ
            хуваалцах шаардлагагүй.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {members.map((m) => {
            const badge = statusBadge(m)
            const busy = busyId === m.id
            return (
              <li key={m.id} className="flex flex-col gap-3 px-5 sm:px-6 py-4 sm:flex-row sm:items-start">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-orange-100 font-bold text-orange-700">
                  {(m.fullName || m.email).charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-gray-900 truncate">{m.fullName || m.email}</p>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{badge.label}</span>
                  </div>
                  {m.fullName && <p className="-mt-1.5 text-sm text-gray-500 truncate">{m.email}</p>}
                  <PermissionChips perms={m.permissions} />
                </div>
                <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                  {busy && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
                  <button
                    type="button"
                    onClick={() => setDialog({ mode: "edit", member: m })}
                    disabled={busy}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Эрх засах
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      aria-label="Бусад үйлдэл"
                      aria-haspopup="menu"
                      aria-expanded={menuId === m.id}
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation()
                        setMenuId(menuId === m.id ? null : m.id)
                      }}
                      className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-50 disabled:opacity-50"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                    {menuId === m.id && (
                      <div role="menu" className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg animate-in fade-in zoom-in-95">
                        {m.status === "invited" && (
                          <MenuItem icon={Send} label="Урилга дахин илгээх" onClick={() => resend(m)} />
                        )}
                        {m.status === "active" && (
                          <MenuItem icon={PauseCircle} label="Түр хаах" onClick={() => setStatus(m, "disabled")} />
                        )}
                        {m.status === "disabled" && (
                          <MenuItem icon={PlayCircle} label="Дахин идэвхжүүлэх" onClick={() => setStatus(m, "active")} />
                        )}
                        <MenuItem
                          icon={Trash2}
                          danger
                          label={m.status === "invited" ? "Урилга цуцлах" : "Багаас хасах"}
                          onClick={() => remove(m)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && !error && members.length > 0 && (
        <p className="border-t border-gray-100 px-5 sm:px-6 py-3 text-xs text-gray-500">
          {members.length} / {max} гишүүн
        </p>
      )}

      {dialog && (
        <MemberDialog
          member={dialog.mode === "edit" ? dialog.member : null}
          onClose={() => setDialog(null)}
          onSaved={async (member, invite) => {
            setDialog(null)
            if (invite) {
              setMembers((list) => [...list, member])
              await announceInvite(member.email, invite.inviteUrl, invite.emailSent)
            } else {
              replace(member)
            }
          }}
        />
      )}
    </section>
  )
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: typeof Send
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium transition ${
        danger ? "text-rose-600 hover:bg-rose-50" : "text-gray-700 hover:bg-gray-50"
      }`}
    >
      <Icon className="h-4 w-4" /> {label}
    </button>
  )
}

function MemberDialog({
  member,
  onClose,
  onSaved,
}: {
  member: TeamMember | null
  onClose: () => void
  onSaved: (member: TeamMember, invite?: { inviteUrl: string | null; emailSent: boolean }) => void
}) {
  const [email, setEmail] = useState(member?.email ?? "")
  const [fullName, setFullName] = useState(member?.fullName ?? "")
  const [permissions, setPermissions] = useState<TeamPermissions>(member?.permissions ?? emptyPermissions())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose()
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
    }
  }, [onClose, saving])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!hasAnyPermission(permissions)) return setError("Дор хаяж нэг модулийн эрх сонгоно уу.")
    setSaving(true)
    try {
      const res = await fetch(member ? `/api/company/team/${member.id}` : "/api/company/team", {
        method: member ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(member ? { fullName, permissions } : { email, fullName, permissions }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || "Хадгалахад алдаа гарлаа.")
      onSaved(result.member, member ? undefined : { inviteUrl: result.inviteUrl, emailSent: result.emailSent })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Хадгалахад алдаа гарлаа.")
      setSaving(false)
    }
  }

  const input =
    "w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5 disabled:opacity-60 disabled:cursor-not-allowed"

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-dialog-title"
    >
      <form onSubmit={submit} className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl animate-in fade-in zoom-in-95">
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">
            {member ? <ShieldCheck className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="member-dialog-title" className="text-lg font-bold text-slate-900">{member ? "Эрх засах" : "Багийн гишүүн урих"}</h2>
            <p className="text-sm text-slate-500 truncate">
              {member ? member.email : "Урилгын холбоос имэйлээр очно (7 хоног хүчинтэй)."}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Хаах" className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {error && <div className="p-3 rounded-xl text-sm font-semibold bg-rose-50 text-rose-600 border border-rose-100">{error}</div>}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1.5">Имэйл *</span>
              <input
                type="email"
                required
                autoFocus={!member}
                disabled={!!member || saving}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hr@company.mn"
                className={input}
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1.5">Нэр <span className="font-normal text-slate-400">· заавал биш</span></span>
              <input
                type="text"
                maxLength={80}
                disabled={saving}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Б. Сараа"
                className={input}
              />
            </label>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">Эрх</span>
            <PermissionMatrix value={permissions} onChange={setPermissions} disabled={saving} />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 sm:px-6 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Болих
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-500/20 hover:bg-orange-600 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : member ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            {member ? "Хадгалах" : "Урилга илгээх"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}

