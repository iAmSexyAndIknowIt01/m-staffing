"use client"

import { useRef, useState, type PointerEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import Magnetic from "./Magnetic"
import { hasFinePointer } from "./motion"

type Role = "staff" | "company"

// Хоёр аудиторт нэг hero — шилжүүлэгчээр гарчиг, тайлбар, товч солигдоно
const CONTENT: Record<Role, { title: string[]; accent: string; text: string; cta: string; href: string; note: string }> = {
  staff: {
    title: ["Завтай цагаараа"],
    accent: "ажилла.",
    text: "Профайлаа бөглөж, завтай өдөр, цагаа тэмдэглэ. Ажил олгогч өөрөө чамайг олно.",
    cta: "Ажил хайх",
    href: "/dashboard/staff/jobs",
    note: "Ажил хайгчдад бүх үйлчилгээ 0₮",
  },
  company: {
    title: ["Хэрэгтэй цагтаа"],
    accent: "ажилтантай.",
    text: "Хэзээ, хэдэн цагт хүн хэрэгтэйгээ сонгоод тохирох ажилтныг хайж ол.",
    cta: "Ажилтан хайх",
    href: "/dashboard/company/search-staff",
    note: "Badge-аар нотлогдсон ажлын туршлага",
  },
}

const TABS: { id: Role; label: string }[] = [
  { id: "staff", label: "Ажил хайгч" },
  { id: "company", label: "Ажил олгогч" },
]

export default function Hero() {
  const [role, setRole] = useState<Role>("staff")
  const c = CONTENT[role]
  const cardRef = useRef<HTMLDivElement>(null)

  const sectionRef = useRef<HTMLElement>(null)

  // Хулганыг дагах гэрэл — карт болон арын фон хоёуланд, зөвхөн хулганатай төхөөрөмж дээр
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || !hasFinePointer()) return
    for (const el of [sectionRef.current, cardRef.current]) {
      if (!el) continue
      const rect = el.getBoundingClientRect()
      el.style.setProperty("--mx", `${e.clientX - rect.left}px`)
      el.style.setProperty("--my", `${e.clientY - rect.top}px`)
    }
  }

  return (
    <section
      ref={sectionRef}
      onPointerMove={onPointerMove}
      className="group/section relative z-10 px-3 sm:px-5 pt-24 md:pt-28 pb-6"
    >
      {/* Арын фон дээр хулганыг дагах гэрэл */}
      <div className="page-spotlight pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/section:opacity-100" />

      <div
        ref={cardRef}
        className="group/hero relative mx-auto max-w-350 min-h-[560px] md:min-h-[max(640px,calc(100svh-8.5rem))] overflow-hidden rounded-[28px] md:rounded-[36px] bg-[#0F1B3D] dark:ring-1 dark:ring-white/10 dark:shadow-[0_30px_120px_-20px_rgba(249,115,22,.25)]"
      >
        {/* BG зураг */}
        <Image
          src="/hero-ub.png"
          alt=""
          fill
          priority
          sizes="(min-width: 1400px) 1400px, 100vw"
          className="object-cover object-[70%_center] animate-ken-burns dark:brightness-110 dark:saturate-110"
        />

        {/* Зүүн талаас бараан градиент — текст уншигдахуйц, баруун тал нь зураг */}
        <div className="absolute inset-0 bg-linear-to-r from-[#0B1230]/95 via-[#0B1230]/70 to-[#0B1230]/10 dark:from-[#0B1230]/90 dark:via-[#0B1230]/55 dark:to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-[#0B1230]/70 to-transparent md:hidden" />

        {/* Хулганыг дагах spotlight */}
        <div className="hero-spotlight pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/hero:opacity-100" />

        {/* CONTENT */}
        <div className="relative z-10 flex min-h-[560px] md:min-h-[max(640px,calc(100svh-8.5rem))] flex-col justify-center px-6 py-14 sm:px-12 md:px-16 lg:px-20">
          {/* Ажил хайгч / Ажил олгогч шилжүүлэгч */}
          <div
            role="group"
            aria-label="Хэн бэ?"
            className="glow-ring inline-flex w-fit gap-1 rounded-full border border-white/20 bg-white/10 p-1.5 backdrop-blur-md animate-fade-up"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={role === t.id}
                onClick={() => setRole(t.id)}
                className={`h-10 rounded-full px-5 text-sm font-bold transition-all duration-300 ${
                  role === t.id
                    ? "bg-[#fff] text-[#0F1B3D] shadow-[0_6px_20px_rgba(0,0,0,.25)]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div key={role} className="animate-fade-up">
            <h1 className="mt-7 max-w-160 text-4xl sm:text-5xl lg:text-[64px] font-black leading-[1.05] tracking-tight text-white">
              {c.title.map((line) => (
                <span key={line} className="block">{line}</span>
              ))}
              <span className="block text-orange-400">{c.accent}</span>
            </h1>

            <p className="mt-5 max-w-130 text-base md:text-xl leading-7 md:leading-8 text-white/85">
              {c.text}
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Magnetic className="w-full sm:w-auto">
                <Link
                  href={c.href}
                  className="orange-btn btn-shine w-full sm:w-auto sm:px-10 h-14 flex items-center justify-center text-base"
                >
                  {c.cta}
                </Link>
              </Magnetic>
              <span className="flex items-center gap-2 text-sm font-semibold text-white/80">
                <span className="size-2 rounded-full bg-orange-400" aria-hidden="true" />
                {c.note}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
