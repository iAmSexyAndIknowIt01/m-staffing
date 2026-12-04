"use client"

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import LinkNext from "next/link"
import { CircleHelp, LifeBuoy, X } from "lucide-react"

interface PageHelpProps {
  // Цонхны гарчиг (жишээ: «Ажилтан хайх хуудас»)
  title: string
  // Зааврын мөрүүд — хуудас бүр өөрийн текстээ дамжуулна
  items: React.ReactNode[]
  // Товчны гадаад төрх (өгөөгүй бол дугуй «?» товч)
  buttonClassName?: string
  // Цонхны доод хэсэгт «Тусламж» хуудас руу холбоос гаргах
  supportHref?: string
}

const EDGE = 16
const GAP = 8
const PANEL_MAX_W = 352
const PANEL_MAX_H = 512

// Цонхыг товчны доор (зай хүрэхгүй бол дээр) дэлгэцэд багтаан байрлуулна.
// body руу portal-оор гаргадаг тул хуудасны хөдөлгөөнт давхаргуудын (dash-in) ард орохгүй.
function panelPosition(button: HTMLElement): React.CSSProperties {
  const rect = button.getBoundingClientRect()
  const width = Math.min(PANEL_MAX_W, window.innerWidth - EDGE * 2)
  const left = Math.min(Math.max(rect.left, EDGE), window.innerWidth - width - EDGE)
  const below = window.innerHeight - rect.bottom - GAP - EDGE
  const above = rect.top - GAP - EDGE
  return below >= 240 || below >= above
    ? { left, width, top: rect.bottom + GAP, maxHeight: Math.min(below, PANEL_MAX_H) }
    : { left, width, bottom: window.innerHeight - rect.top + GAP, maxHeight: Math.min(above, PANEL_MAX_H) }
}

// «?» товч. Дарахад тухайн хуудсыг хэрхэн ашиглах заавар гарна.
// Гадна дарах эсвэл Escape дарахад хаагдана.
export default function PageHelp({ title, items, buttonClassName, supportHref }: PageHelpProps) {
  const [style, setStyle] = useState<React.CSSProperties | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const open = style !== null

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node
      if (!buttonRef.current?.contains(target) && !panelRef.current?.contains(target)) setStyle(null)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setStyle(null)
    // Хуудас гүйлгэх, цонхны хэмжээ өөрчлөхөд товчийг дагана
    const onMove = () => buttonRef.current && setStyle(panelPosition(buttonRef.current))
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    window.addEventListener("scroll", onMove, { passive: true })
    window.addEventListener("resize", onMove)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("scroll", onMove)
      window.removeEventListener("resize", onMove)
    }
  }, [open])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setStyle(open || !buttonRef.current ? null : panelPosition(buttonRef.current))}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Энэ хуудасны заавар"
        title="Заавар"
        className={
          buttonClassName ??
          `w-9 h-9 shrink-0 rounded-full inline-flex items-center justify-center transition ${
            open
              ? "bg-orange-100 text-orange-600"
              : "text-gray-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:text-orange-400 dark:hover:bg-orange-500/15"
          }`
        }
      >
        <CircleHelp className="w-5 h-5 shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={title}
            style={style}
            className="animate-fade-in fixed z-60 overflow-y-auto rounded-2xl border border-gray-100 bg-white p-4 shadow-xl text-left"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-bold text-gray-900">{title}</p>
              <button
                type="button"
                onClick={() => setStyle(null)}
                aria-label="Хаах"
                className="-mt-1 -mr-1 p-1 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="mt-2.5 space-y-2">
              {items.map((item, i) => (
                <li key={i} className="flex gap-2 text-sm font-normal leading-relaxed text-gray-600">
                  <span className="mt-2 w-1.5 h-1.5 shrink-0 rounded-full bg-orange-500" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {supportHref && (
              <LinkNext
                href={supportHref}
                onClick={() => setStyle(null)}
                className="mt-3 flex items-center gap-2 border-t border-gray-100 pt-3 text-sm font-semibold text-orange-600 hover:underline"
              >
                <LifeBuoy className="w-4 h-4 shrink-0" />
                Асуудал гарвал «Тусламж» хэсэгт хандана уу
              </LinkNext>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
