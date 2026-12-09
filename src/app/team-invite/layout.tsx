import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Багийн урилга",
  robots: { index: false, follow: false },
}

export default function TeamInviteLayout({ children }: { children: React.ReactNode }) {
  return children
}
