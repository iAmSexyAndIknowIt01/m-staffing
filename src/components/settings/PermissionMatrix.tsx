"use client"

import { Check, Minus } from "lucide-react"
import {
  TEAM_ACTION_LABELS,
  TEAM_ACTIONS,
  TEAM_MODULES,
  VISIBLE_TEAM_MODULES,
  emptyPermissions,
  fullPermissions,
  isActionSupported,
  type TeamAction,
  type TeamModule,
  type TeamPermissions,
} from "@/lib/teamPermissions"

const VISIBLE_MODULES = VISIBLE_TEAM_MODULES

// Нэг нүдийг сэлгэх: засах/үүсгэх эрх өгвөл харах эрх автоматаар орно,
// харах эрхийг авбал засах/үүсгэх эрх хамт хасагдана
export function togglePermission(perms: TeamPermissions, module: TeamModule, action: TeamAction): TeamPermissions {
  const current = perms[module]
  const value = !current[action]
  let next = { ...current, [action]: value }
  if (action === "view" && !value) next = { view: false, edit: false, create: false }
  if (action !== "view" && value) next.view = true
  return { ...perms, [module]: next }
}

const PRESETS: { label: string; build: () => TeamPermissions }[] = [
  {
    label: "Бүгдийг харах",
    build: () => {
      const p = emptyPermissions()
      for (const m of TEAM_MODULES) p[m.key].view = true
      return p
    },
  },
  { label: "Бүх эрх", build: fullPermissions },
  { label: "Цэвэрлэх", build: emptyPermissions },
]

interface Props {
  value: TeamPermissions
  onChange: (value: TeamPermissions) => void
  disabled?: boolean
}

// Модуль × (харах, засах, шинээр үүсгэх) эрхийн хүснэгт
export default function PermissionMatrix({ value, onChange, disabled }: Props) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">Түргэн сонголт:</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange(p.build())}
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200">
        <table className="w-full min-w-[440px] text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th scope="col" className="px-4 py-2.5 text-left font-semibold">Модуль</th>
              {TEAM_ACTIONS.map((a) => (
                <th key={a} scope="col" className="w-24 px-2 py-2.5 text-center font-semibold">{TEAM_ACTION_LABELS[a]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {VISIBLE_MODULES.map((m) => (
              <tr key={m.key} className="border-t border-slate-100">
                <th scope="row" className="px-4 py-3 text-left font-normal">
                  <span className="block font-semibold text-slate-800">{m.label}</span>
                  <span className="block text-xs text-slate-500">{m.description}</span>
                </th>
                {TEAM_ACTIONS.map((a) => {
                  const supported = isActionSupported(m.key, a)
                  const checked = value[m.key][a]
                  if (!supported) {
                    return (
                      <td key={a} className="px-2 py-3 text-center">
                        <span className="inline-grid h-6 w-6 place-items-center text-slate-300" title="Энэ модульд хамааралгүй">
                          <Minus className="h-4 w-4" aria-hidden="true" />
                          <span className="sr-only">Хамааралгүй</span>
                        </span>
                      </td>
                    )
                  }
                  return (
                    <td key={a} className="px-2 py-3 text-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`${m.label}: ${TEAM_ACTION_LABELS[a]}`}
                        disabled={disabled}
                        onClick={() => onChange(togglePermission(value, m.key, a))}
                        className={`inline-grid h-6 w-6 place-items-center rounded-md border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-50 ${
                          checked
                            ? "border-orange-500 bg-orange-500 text-white"
                            : "border-slate-300 bg-white text-transparent hover:border-orange-400"
                        }`}
                      >
                        <Check className="h-4 w-4" strokeWidth={3} />
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        «Засах» эсвэл «Шинээр үүсгэх» эрх сонговол «Харах» эрх автоматаар нэмэгдэнэ. Багийн гишүүдийг удирдах, имэйлийн
        тохиргоог зөвхөн компанийн эзэн хийнэ.
      </p>
    </div>
  )
}
