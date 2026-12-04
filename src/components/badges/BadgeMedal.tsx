import {
  BadgeCheck,
  Clock,
  Flame,
  HeartHandshake,
  Handshake,
  House,
  ListChecks,
  MessageCircle,
  Rocket,
  ShieldCheck,
  Shirt,
  Smile,
  Sun,
  Sunset,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import { useId } from "react"
import { badgeDef, type BadgeSource } from "@/lib/contractBadges"

// GitHub-ийн achievement шиг дугуй медаль: badge бүр өөрийн дүрс, өнгөтэй
// brand: true → дүрсний оронд алтлаг M лого (системийн badge)
type Look = { icon: LucideIcon; from: string; to: string; brand?: boolean }

const LOOK: Record<string, Look> = {
  // ажилтны badge
  punctual: { icon: Clock, from: "#38bdf8", to: "#2563eb" },
  positive: { icon: Smile, from: "#fde047", to: "#f97316" },
  communicator: { icon: MessageCircle, from: "#5eead4", to: "#0d9488" },
  attitude: { icon: Flame, from: "#fb923c", to: "#dc2626" },
  well_dressed: { icon: Shirt, from: "#f0abfc", to: "#a21caf" },
  fast_learner: { icon: Rocket, from: "#a5b4fc", to: "#4f46e5" },
  team_player: { icon: Users, from: "#86efac", to: "#16a34a" },
  reliable: { icon: ShieldCheck, from: "#94a3b8", to: "#334155" },
  // компанийн badge
  great_place: { icon: House, from: "#6ee7b7", to: "#059669" },
  positive_env: { icon: Sun, from: "#fde047", to: "#f59e0b" },
  on_time_leave: { icon: Sunset, from: "#fdba74", to: "#e11d48" },
  fair_pay: { icon: Wallet, from: "#4ade80", to: "#15803d" },
  supportive: { icon: HeartHandshake, from: "#f9a8d4", to: "#db2777" },
  growth: { icon: TrendingUp, from: "#7dd3fc", to: "#0369a1" },
  respectful: { icon: Handshake, from: "#c4b5fd", to: "#7c3aed" },
  clear_tasks: { icon: ListChecks, from: "#67e8f9", to: "#0e7490" },
  // системийн badge
  first_job_search: { icon: BadgeCheck, from: "#fde68a", to: "#92400e", brand: true },
  first_staff_search: { icon: BadgeCheck, from: "#fde68a", to: "#92400e", brand: true },
}

const FALLBACK: Look = { icon: BadgeCheck, from: "#cbd5e1", to: "#64748b" }

const SIZES = {
  sm: { box: "h-10 w-10", icon: "h-5 w-5", logo: "h-6 w-6", ring: 3 },
  md: { box: "h-16 w-16", icon: "h-7 w-7", logo: "h-10 w-10", ring: 4 },
  lg: { box: "h-20 w-20", icon: "h-9 w-9", logo: "h-12 w-12", ring: 5 },
}

const GOLD_RIM = "linear-gradient(135deg, #fef3c7 0%, #fbbf24 30%, #b45309 60%, #fcd34d 85%, #92400e 100%)"
const GOLD_DISC = "radial-gradient(circle at 30% 25%, rgba(255,255,255,.22), transparent 55%), linear-gradient(160deg, #78350f, #451a03)"

// M-Staffing-ийн тууз хэлбэрийн M (brand/m-profile.svg), алтан өнгөөр
function GoldenM({ className }: { className: string }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg viewBox="212 223 600 600" className={`relative ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`${id}-leg`} gradientUnits="userSpaceOnUse" x1="0" y1="280" x2="0" y2="770">
          <stop offset="0" stopColor="#fffbeb" />
          <stop offset="0.45" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id={`${id}-fold`} gradientUnits="userSpaceOnUse" x1="300" y1="338" x2="512" y2="572">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="118" style={{ filter: "drop-shadow(0 18px 14px rgba(0,0,0,.35))" }}>
        <path d="M300 708 V338" stroke={`url(#${id}-leg)`} />
        <path d="M300 338 L512 572" stroke={`url(#${id}-fold)`} />
        <path d="M512 572 L724 338 V708" stroke={`url(#${id}-leg)`} />
      </g>
    </svg>
  )
}

interface Props {
  // Badge-ийг өгсөн тал: "company" → ажилтны badge, "staff" → компанийн badge, "system" → системийн badge
  giver: BadgeSource
  badge: string
  size?: keyof typeof SIZES
  count?: number
  muted?: boolean
  // Хулгана аваачихад (эсвэл фокуслахад) badge ямар тохиолдолд өгөгддөгийг харуулах
  tooltip?: boolean
}

export default function BadgeMedal({ giver, badge, size = "md", count, muted, tooltip = true }: Props) {
  const look = LOOK[badge] ?? FALLBACK
  const s = SIZES[size]
  const Icon = look.icon
  const def = badgeDef(giver, badge)
  const label = def?.label ?? badge
  const who =
    giver === "system" ? "Системээс автоматаар өгдөг" : giver === "company" ? "Ажил олгогч ажилтандаа өгдөг" : "Ажилтан ажил олгогчдоо өгдөг"
  return (
    <span
      className={`badge-medal group/medal relative inline-grid shrink-0 place-items-center outline-none ${s.box} ${muted ? "opacity-40 grayscale" : ""}`}
      tabIndex={tooltip && def ? 0 : undefined}
    >
      {tooltip && def && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2.5 w-56 -translate-x-1/2 translate-y-1 rounded-xl px-3 py-2.5 text-left opacity-0 shadow-xl transition duration-150 group-hover/medal:translate-y-0 group-hover/medal:opacity-100 group-focus-visible/medal:translate-y-0 group-focus-visible/medal:opacity-100"
          style={{ background: "#0f172a", color: "#fff" }}
        >
          <span className="block text-[13px] font-bold leading-snug">{def.label}</span>
          <span className="mt-0.5 block text-xs font-normal leading-snug" style={{ color: "#cbd5e1" }}>{def.description}</span>
          <span className="mt-1.5 block text-[10px] font-semibold uppercase tracking-wide" style={{ color: look.from }}>{who}</span>
          <span aria-hidden className="absolute left-1/2 top-full -translate-x-1/2 border-[6px] border-transparent" style={{ borderTopColor: "#0f172a" }} />
        </span>
      )}
      <span
        aria-hidden
        className="absolute inset-0 rounded-full shadow-md"
        style={{ background: look.brand ? GOLD_RIM : `linear-gradient(135deg, ${look.from}, ${look.to})` }}
      />
      <span
        aria-hidden
        className="absolute rounded-full"
        style={{
          inset: s.ring,
          background: look.brand
            ? GOLD_DISC
            : `radial-gradient(circle at 30% 25%, rgba(255,255,255,.45), transparent 55%), linear-gradient(160deg, ${look.to}, ${look.from})`,
        }}
      />
      {/* .badge-in дотор байхад гялбаа нэг удаа гүйнэ (globals.css) */}
      <span aria-hidden className="badge-sheen pointer-events-none absolute inset-0 overflow-hidden rounded-full" />
      {look.brand ? <GoldenM className={s.logo} /> : <Icon className={`relative ${s.icon} text-white drop-shadow`} strokeWidth={2.25} aria-hidden />}
      {count !== undefined && count > 1 && (
        <span className="absolute -bottom-1 -right-1 rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-900">
          x{count}
        </span>
      )}
      <span className="sr-only">{label}</span>
    </span>
  )
}
