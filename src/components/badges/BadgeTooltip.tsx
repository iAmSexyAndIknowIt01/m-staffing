"use client"

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"

const MARGIN = 8 // дэлгэцийн ирмэгээс хамгийн бага зай
const GAP = 10 // медаль ба тайлбарын хоорондох зай

// Нэг удаад нэг л тайлбар нээлттэй байна
let closeOpen: (() => void) | null = null

// Медалийн тайлбарын нээх/хаах төлөв:
//   хулгана → hover-оор, утас → дарж нээгээд дахин дарах / гадна дарах / гүйлгэхэд хаагдана,
//   гар → Tab-аар фокуслахад нээгдэж, Enter/Space-ээр солигдоно, Escape-ээр хаагдана
export function useBadgeTooltip(enabled: boolean, anchorRef: RefObject<HTMLElement | null>) {
  const [open, setOpen] = useState(false)
  const pointerType = useRef<string>("mouse")
  const id = useId()

  const close = useCallback(() => setOpen(false), [])
  const show = useCallback(() => {
    if (closeOpen && closeOpen !== close) closeOpen()
    closeOpen = close
    setOpen(true)
  }, [close])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!anchorRef.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close()
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    window.addEventListener("scroll", close, true)
    window.addEventListener("resize", close)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("scroll", close, true)
      window.removeEventListener("resize", close)
      if (closeOpen === close) closeOpen = null
    }
  }, [open, close, anchorRef])

  if (!enabled) return { open: false, id, anchorProps: {} }

  const toggle = () => (open ? close() : show())
  const anchorProps = {
    tabIndex: 0,
    role: "button",
    "aria-expanded": open,
    "aria-describedby": open ? id : undefined,
    onPointerDown: (e: React.PointerEvent) => {
      pointerType.current = e.pointerType
    },
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && show(),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && close(),
    // Хулганаар дарахад hover-оор аль хэдийн нээгдсэн тул солихгүй
    onClick: () => pointerType.current !== "mouse" && toggle(),
    onFocus: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.matches(":focus-visible") && show(),
    onBlur: close,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        toggle()
      }
    },
  }
  return { open, id, anchorProps }
}

// Дэлгэцийн хүрээнд багтаан байрлуулдаг тайлбар: дээд талд зай хүрэхгүй бол доор нь,
// захад ойр бол дотогшоо шилжиж, сум нь медаль руугаа заасаар байна
export function BadgeTooltipPopover({ anchorRef, id, children }: { anchorRef: RefObject<HTMLElement | null>; id: string; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; arrow: number; below: boolean } | null>(null)

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect()
    const box = boxRef.current
    if (!anchor || !box) return
    const w = box.offsetWidth
    const h = box.offsetHeight
    const vw = document.documentElement.clientWidth
    const center = anchor.left + anchor.width / 2
    const left = Math.min(Math.max(center - w / 2, MARGIN), vw - w - MARGIN)
    const below = anchor.top - GAP - h < MARGIN
    const top = below ? anchor.bottom + GAP : anchor.top - GAP - h
    setPos({ top, left, below, arrow: Math.min(Math.max(center - left, 14), w - 14) })
  }, [anchorRef])

  return createPortal(
    <div
      ref={boxRef}
      id={id}
      role="tooltip"
      className={`pointer-events-none fixed z-[100] w-56 max-w-[calc(100vw-16px)] rounded-xl px-3 py-2.5 text-left shadow-xl transition duration-150 ${
        pos ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"
      }`}
      style={{ background: "#0f172a", color: "#fff", top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
    >
      {children}
      {pos && (
        <span
          aria-hidden
          className={`absolute -translate-x-1/2 border-[6px] border-transparent ${pos.below ? "bottom-full" : "top-full"}`}
          style={{ left: pos.arrow, [pos.below ? "borderBottomColor" : "borderTopColor"]: "#0f172a" }}
        />
      )}
    </div>,
    document.body
  )
}
