"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { createPortal } from "react-dom"
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  History,
  KeyRound,
  Loader2,
  MailCheck,
  MailWarning,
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
  // Түр нууц үгээр нэвтэрч өөрийн нууц үгээ тохируулаагүй
  pendingPassword: boolean
  inviteExpired: boolean
  invitedAt: string
  joinedAt: string | null
  createdAt: string
}

// Багцаас хамаарсан нэмэлт хэрэглэгчийн хязгаар (админыг тооцохгүй)
export interface TeamLimitInfo {
  planType: "free" | "starter" | "standard" | "premium"
  planName: string
  extra: number
  used: number
}

// Хязгаараас хэтэрсэн, хамгийн сүүлд нэмэгдсэн гишүүд (сервер дээрх excessMembers-тэй ижил дүрэм)
export function overLimitMembers(members: TeamMember[], extra: number): TeamMember[] {
  const holders = members
    .filter((m) => m.status !== "disabled")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return holders.slice(0, Math.max(0, holders.length - extra))
}

function statusBadge(m: TeamMember) {
  if (m.status === "disabled") return { label: "Түр хаасан", cls: "bg-slate-100 text-slate-600 border-slate-200" }
  if (m.inviteExpired) return { label: "Урилгын хугацаа дууссан", cls: "bg-rose-50 text-rose-700 border-rose-100" }
  if (m.status === "active" && m.pendingPassword) return { label: "Нууц үгээ тохируулаагүй", cls: "bg-amber-50 text-amber-700 border-amber-100" }
  if (m.status === "active") return { label: "Идэвхтэй", cls: "bg-emerald-50 text-emerald-700 border-emerald-100" }
  return { label: "Нэвтэрч ороогүй", cls: "bg-amber-50 text-amber-700 border-amber-100" }
}

// Урилга / дахин илгээсний үр дүн: түр нууц үгийг эзэнд нэг л удаа харуулна
export interface InviteResult {
  email: string
  emailSent: boolean
  validDays: number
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

export default function TeamSection() {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [limit, setLimit] = useState<TeamLimitInfo | null>(null)
  const [enforcing, setEnforcing] = useState(false)
  const [graceUntil, setGraceUntil] = useState<string | null>(null)
  const [autoDisabledCount, setAutoDisabledCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ mode: "invite" } | { mode: "edit"; member: TeamMember } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null)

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
        setLimit(result.limit)
        setGraceUntil(result.graceUntil ?? null)
        setAutoDisabledCount(result.autoDisabledIds?.length ?? 0)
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

  const extra = limit?.extra ?? 0
  const used = members.filter((m) => m.status !== "disabled").length
  const excess = limit ? overLimitMembers(members, extra) : []
  const full = !!limit && used >= extra

  const enforceLimit = async () => {
    if (!limit || excess.length === 0) return
    const names = excess.map((m) => m.fullName || m.email)
    const ok = await showConfirm(
      `Таны «${limit.planName}» ${extra === 0 ? "зөвхөн админ эрхтэй" : `админаас гадна ${extra} хэрэглэгчийн эрхтэй`}. ` +
        `Хамгийн сүүлд нэмэгдсэн ${excess.length} гишүүн идэвхгүй болж, системд нэвтрэх боломжгүй болно. ` +
        "Тэднийг устгахгүй — том багцад шилжсэний дараа дахин идэвхжүүлж болно.",
      {
        title: `${excess.length} гишүүнийг идэвхгүй болгох уу?`,
        confirmLabel: "Идэвхгүй болгох",
        danger: true,
        subject: { name: names[0], details: names.slice(1) },
      }
    )
    if (!ok) return
    setEnforcing(true)
    try {
      const res = await fetch("/api/company/team/enforce-limit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: excess.map((m) => m.id) }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (result.code === "STALE") setReloadKey((k) => k + 1)
        throw new Error(result.error || "Алдаа гарлаа.")
      }
      setMembers(result.members)
      if (result.limit) setLimit(result.limit)
      setGraceUntil(null)
    } catch (err) {
      await showAlert(err instanceof Error ? err.message : "Алдаа гарлаа.", { tone: "error" })
    } finally {
      setEnforcing(false)
    }
  }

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
    setInviteResult({ email: m.email, emailSent: result.emailSent, validDays: result.validDays ?? 7 })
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
        ? "Илгээсэн нэвтрэх мэдээлэл хүчингүй болно."
        : "Гишүүн компанийн мэдээлэлд хандах эрхээ шууд алдана.",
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
              Хамт ажиллагсдаа урьж, модуль тус бүр дээр харах, засах, шинээр үүсгэх эрх олгоно. Гишүүнд нэг удаагийн нууц үг
              имэйлээр очих бөгөөд анх нэвтрэхдээ өөрийн нууц үгээ тохируулна.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDialog({ mode: "invite" })}
          disabled={loading || !limit || full}
          title={full ? "Багцын хэрэглэгчийн хязгаарт хүрсэн" : undefined}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-500/20 transition hover:bg-orange-600 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" /> Гишүүн урих
        </button>
      </header>

      {!loading && !error && limit && (
        <div className="flex flex-col gap-2 border-b border-gray-100 bg-gray-50/60 px-5 sm:px-6 py-3 text-sm sm:flex-row sm:items-center">
          <p className="text-gray-600">
            <span className="font-semibold text-gray-900">{limit.planName}</span> ·{" "}
            {extra === 0 ? "зөвхөн админ" : <>админ + <b className="text-gray-900">{used}</b> / {extra} хэрэглэгч</>}
          </p>
          {limit.planType !== "premium" && (
            <Link href="/dashboard/company/billing" className="inline-flex items-center gap-1 font-semibold text-orange-600 hover:text-orange-700 sm:ml-auto">
              Багц ахиулах <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}

      {!loading && !error && autoDisabledCount > 0 && (
        <p role="status" className="mx-5 mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Багцын хязгаараас хэтэрсэн тул хамгийн сүүлд нэмэгдсэн {autoDisabledCount} гишүүнийг автоматаар идэвхгүй болголоо. Том
          багцад шилжсэний дараа дахин идэвхжүүлж болно.
        </p>
      )}

      {!loading && !error && excess.length > 0 && limit && (
        <div role="alert" className="m-5 mb-0 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold">Багийн гишүүд таны багцын хязгаараас {excess.length}-оор илүү байна</p>
              <p>
                «{limit.planName}» {extra === 0 ? "зөвхөн админ эрхтэй" : `админаас гадна ${extra} хэрэглэгчийн эрхтэй`}.
                Багцад тааруулахын тулд хамгийн сүүлд нэмэгдсэн дараах гишүүд идэвхгүй болно:
              </p>
              {graceUntil && (
                <p className="font-semibold">
                  {formatDate(graceUntil)}-ний дотор шийдвэрлэхгүй бол эдгээр гишүүд автоматаар идэвхгүй болно. Та өөр гишүүнийг
                  түр хааж эсвэл хасаж, аль гишүүнээ үлдээхээ өөрөө сонгож болно.
                </p>
              )}
              <ul className="list-disc pl-5">
                {excess.map((m) => (
                  <li key={m.id} className="break-all">{m.fullName ? `${m.fullName} (${m.email})` : m.email}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={enforceLimit}
                  disabled={enforcing}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {enforcing && <Loader2 className="h-4 w-4 animate-spin" />} Зөвшөөрч, идэвхгүй болгох
                </button>
                <Link href="/dashboard/company/billing" className="inline-flex items-center rounded-xl border border-amber-300 px-4 py-2 font-semibold text-amber-800 hover:bg-amber-100">
                  Багц ахиулах
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {!loading && !error && full && excess.length === 0 && members.length > 0 && extra > 0 && (
        <p className="mx-5 mt-5 rounded-xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          Хэрэглэгчийн эрх дүүрсэн байна («{limit?.planName}»). Шинэ гишүүн нэмэхийн тулд багцаа ахиулах эсвэл
          одоогийн гишүүнээ түр хааж / хасна уу.
        </p>
      )}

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
          {extra === 0 ? (
            <>
              <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
                Таны одоогийн багц зөвхөн админ эрхтэй. <b>Стандарт</b> багцаар админаас гадна 2, <b>Премиум</b> багцаар 4
                хүртэл хамт ажиллагсдаа нэмж болно.
              </p>
              <Link
                href="/dashboard/company/billing"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
              >
                Багцууд харах <ArrowUpRight className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
              HR, менежер зэрэг хамт ажиллагсдаа урьж, зар нийтлэх, анкет хянах ажлаа хуваарилаарай. Нэг имэйл, нууц үгээ
              хуваалцах шаардлагагүй.
            </p>
          )}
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
                        {m.status === "active" && m.pendingPassword && (
                          <MenuItem icon={KeyRound} label="Шинэ түр нууц үг илгээх" onClick={() => resend(m)} />
                        )}
                        {m.status === "invited" && (
                          <MenuItem icon={Send} label="Урилга дахин илгээх" onClick={() => resend(m)} />
                        )}
                        {m.status !== "disabled" && (
                          <MenuItem icon={PauseCircle} label="Түр хаах" onClick={() => setStatus(m, "disabled")} />
                        )}
                        {m.status === "disabled" && !full && (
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
          {extra === 0 ? `${used} идэвхтэй гишүүн · багц зөвхөн админ эрхтэй` : `${used} / ${extra} хэрэглэгчийн эрх ашиглаж байна`}{members.length > used ? ` · ${members.length - used} түр хаасан` : ""}
        </p>
      )}

      {!loading && !error && members.length > 0 && <ActivityLog />}

      {dialog && (
        <MemberDialog
          member={dialog.mode === "edit" ? dialog.member : null}
          onClose={() => setDialog(null)}
          onSaved={(member, invite) => {
            setDialog(null)
            if (invite) {
              setMembers((list) => [...list, member])
              setInviteResult(invite)
            } else {
              replace(member)
            }
          }}
        />
      )}

      {inviteResult && <InviteResultDialog result={inviteResult} onClose={() => setInviteResult(null)} />}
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
  onSaved: (member: TeamMember, invite?: InviteResult) => void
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
      onSaved(
        result.member,
        member
          ? undefined
          : { email: result.member.email, emailSent: result.emailSent, validDays: result.validDays ?? 7 }
      )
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
              {member ? member.email : "Нэг удаагийн нууц үг имэйлээр очно (7 хоног хүчинтэй)."}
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


function InviteResultDialog({ result, onClose }: { result: InviteResult; onClose: () => void }) {
  const { email, emailSent, validDays } = result

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-result-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl animate-in fade-in zoom-in-95">
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
              emailSent ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
            }`}
          >
            {emailSent ? <MailCheck className="h-5 w-5" /> : <MailWarning className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="invite-result-title" className="text-lg font-bold text-slate-900">
              {emailSent ? "Урилга илгээгдлээ" : "Урилгын имэйл очсонгүй"}
            </h2>
            <p className="text-sm text-slate-500">
              {emailSent ? (
                <>
                  Нэвтрэх мэдээлэл <b className="text-slate-700 break-all">{email}</b> хаяг руу илгээгдлээ.
                </>
              ) : (
                <>
                  <b className="text-slate-700 break-all">{email}</b> хаяг руу имэйл илгээж чадсангүй. Хэсэг хугацааны дараа гишүүний
                  цэснээс «Урилга дахин илгээх»-ийг дарна уу.
                </>
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Хаах" className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="space-y-1.5 px-5 sm:px-6 py-5 text-sm text-slate-600">
          <li>• Гишүүн имэйлдээ ирсэн мэдээллээр «Ажил олгогч» сонгож нэвтэрнэ.</li>
          <li>• Шинэ хэрэглэгч бол нэг удаагийн нууц үг очих бөгөөд анх нэвтрэхдээ өөрийн нууц үгийг тохируулна.</li>
          <li>• Аюулгүй байдлын үүднээс нууц үгийг зөвхөн гишүүний имэйлд илгээдэг, танд харагдахгүй.</li>
          <li>• Урилга {validDays} хоног хүчинтэй.</li>
        </ul>

        <div className="flex justify-end border-t border-slate-100 px-5 sm:px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-500/20 hover:bg-orange-600"
          >
            Ойлголоо
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

function formatDate(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`
}

const ACTION_LABELS: Record<string, string> = {
  "job.create": "ажлын зар нийтэлсэн",
  "job.update": "ажлын зар зассан",
  "job.delete": "ажлын зар устгасан",
  "job.renew": "ажлын зар сунгасан",
  "applicant.status": "анкетын төлөв өөрчилсөн",
  "staff.contact": "ажилтны холбоо барих мэдээлэл нээсэн (М токен)",
  "contract.create": "цахим гэрээ үүсгэсэн",
  "contract.update": "цахим гэрээ шинэчилсэн",
  "employee_contract.create": "ажилтны гэрээ нэмсэн",
  "profile.update": "компанийн профайл зассан",
  "billing.upgrade": "багц худалдан авах хүсэлт илгээсэн",
  "team.invite": "багийн гишүүн урьсан",
  "team.update": "багийн гишүүний эрх/төлөв өөрчилсөн",
  "team.remove": "багийн гишүүн хассан",
}

interface ActivityItem {
  id: string
  actor: string
  actorEmail: string
  isOwner: boolean
  action: string
  details: Record<string, unknown>
  createdAt: string
}

function detailText(a: ActivityItem): string {
  const d = a.details
  if (typeof d.title === "string") return `«${d.title}»`
  if (typeof d.email === "string") return d.email
  return ""
}

// Хэн (админ эсвэл аль гишүүн) компанийн нэрийн өмнөөс юу хийснийг харуулна
function ActivityLog() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<ActivityItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || items) return
    let cancelled = false
    fetch("/api/company/team/activity?limit=30", { cache: "no-store" })
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Үйлдлийн түүхийг ачаалж чадсангүй.")
        if (!cancelled) setItems(result.items)
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Алдаа гарлаа."))
    return () => {
      cancelled = true
    }
  }, [open, items])

  return (
    <div className="border-t border-gray-100">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-5 sm:px-6 py-3 text-left text-sm font-semibold text-gray-700 hover:bg-gray-50"
      >
        <History className="h-4 w-4 text-gray-400" /> Үйлдлийн түүх
        <span className="font-normal text-gray-400">· хэн юу хийсэн</span>
        <ChevronDown className={`ml-auto h-4 w-4 text-gray-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-5 sm:px-6 pb-4">
          {error ? (
            <p className="text-sm text-rose-600">{error}</p>
          ) : !items ? (
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Ачаалж байна…
            </p>
          ) : items.length === 0 ? (
            <p className="text-sm text-gray-500">Одоогоор бүртгэгдсэн үйлдэл алга.</p>
          ) : (
            <ul className="space-y-2">
              {items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className={`font-semibold ${a.isOwner ? "text-orange-700" : "text-gray-900"}`} title={a.actorEmail}>
                    {a.actor}
                  </span>
                  <span className="text-gray-600">
                    {ACTION_LABELS[a.action] ?? a.action} {detailText(a)}
                  </span>
                  <time className="ml-auto text-xs text-gray-400" dateTime={a.createdAt}>
                    {new Date(a.createdAt).toLocaleString("mn-MN", { dateStyle: "short", timeStyle: "short" })}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
