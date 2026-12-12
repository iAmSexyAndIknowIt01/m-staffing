import { Check, Minus, ShieldCheck } from "lucide-react"
import BackLink from "@/components/common/BackLink"
import { TEAM_ACTION_LABELS, TEAM_ACTIONS, VISIBLE_TEAM_MODULES as VISIBLE_MODULES, isActionSupported, type TeamPermissions } from "@/lib/teamPermissions"

// Багийн гишүүний «Тохиргоо» — өөрт олгосон эрхийг харуулна (өөрчлөхийг зөвхөн эзэн хийнэ)
export default function MemberAccessPanel({
  email,
  name,
  permissions,
}: {
  email: string
  name: string | null
  permissions: TeamPermissions
}) {
  return (
    <div className="animate-fade-in space-y-6 sm:space-y-8 p-1">
      <div className="space-y-2">
        <BackLink href="/dashboard" label="Хянах самбар" />
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">Тохиргоо</h1>
        <p className="text-gray-500 text-sm">Та компанийн багийн гишүүнээр нэвтэрсэн байна.</p>
      </div>

      <section aria-labelledby="my-access-title" className="bg-white border border-gray-100 rounded-3xl shadow-sm overflow-hidden">
        <header className="flex items-start gap-3 px-5 sm:px-6 py-5 border-b border-gray-100">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="my-access-title" className="font-semibold text-gray-900">Миний эрх</h2>
            <p className="text-sm text-gray-500 truncate">{name ? `${name} · ${email}` : email}</p>
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <th scope="col" className="px-5 sm:px-6 py-2.5 text-left font-semibold">Модуль</th>
                {TEAM_ACTIONS.map((a) => (
                  <th key={a} scope="col" className="w-28 px-2 py-2.5 text-center font-semibold">{TEAM_ACTION_LABELS[a]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {VISIBLE_MODULES.map((m) => (
                <tr key={m.key} className="border-t border-gray-100">
                  <th scope="row" className="px-5 sm:px-6 py-3 text-left font-semibold text-gray-800">{m.label}</th>
                  {TEAM_ACTIONS.map((a) => (
                    <td key={a} className="px-2 py-3 text-center">
                      {!isActionSupported(m.key, a) ? (
                        <Minus className="mx-auto h-4 w-4 text-gray-300" aria-label="Хамааралгүй" />
                      ) : permissions[m.key][a] ? (
                        <Check className="mx-auto h-5 w-5 text-emerald-600" strokeWidth={3} aria-label="Эрхтэй" />
                      ) : (
                        <span className="text-gray-300" aria-label="Эрхгүй">✕</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-gray-100 px-5 sm:px-6 py-3 text-xs text-gray-500">
          Нэмэлт эрх хэрэгтэй бол компанийн эзэнд хандана уу. Нууц үгээ мартсан бол нэвтрэх хуудасны «Нууц үгээ мартсан уу?»
          холбоосоор сэргээнэ.
        </p>
      </section>
    </div>
  )
}
