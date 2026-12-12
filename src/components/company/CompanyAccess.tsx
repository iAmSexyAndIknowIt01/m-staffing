"use client"

import { createContext, useContext } from "react"
import { can as canDo, type TeamAction, type TeamModule, type TeamPermissions } from "@/lib/teamPermissions"

// Компанийн багийн гишүүний эрхийг клиент компонентуудад дамжуулна (товч нуух г.м.).
// Энэ нь зөвхөн UI-н тав тухын тулд — бодит хамгаалалтыг proxy.ts (сервер) хийнэ.
export interface CompanyAccess {
  // null — компанийн эзэн (бүх эрхтэй)
  permissions: TeamPermissions | null
  memberName: string | null
  email: string | null
}

const CompanyAccessContext = createContext<CompanyAccess>({ permissions: null, memberName: null, email: null })

export const CompanyAccessProvider = CompanyAccessContext

export function useCompanyAccess() {
  const access = useContext(CompanyAccessContext)
  return {
    ...access,
    isMember: access.permissions !== null,
    isOwner: access.permissions === null,
    can: (module: TeamModule, action: TeamAction) => canDo(access.permissions, module, action),
  }
}
