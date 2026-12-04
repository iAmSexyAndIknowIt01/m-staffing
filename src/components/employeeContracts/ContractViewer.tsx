"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, History, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react"
import { formatDate, type ContractExtension, type ContractFile } from "@/lib/employeeContracts"

// Гэрээний хуудсыг харах хэсгүүд — компани болон ажилтны дэлгэрэнгүй хоёулаа ашиглана

export type Image = { url: string; name: string }
export type FileWithUrl = ContractFile & { url?: string | null }

export const toImages = (files: FileWithUrl[]): Image[] =>
  files.filter((f) => f.url && f.type.startsWith("image/")).map((f) => ({ url: f.url as string, name: f.name }))

// Хуудсын жижиг зураг (зураг бол томоор харах, PDF бол шинэ цонхонд нээх)
export function PageTile({ file, number, onOpen, small }: { file: FileWithUrl; number: number; onOpen: () => void; small?: boolean }) {
  const badge = <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">{number}</span>
  if (file.url && file.type.startsWith("image/")) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${number}-р хуудсыг томоор харах`}
        className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-slate-200 bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
      >
        <img src={file.url} alt={`${number}-р хуудас`} className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-[1.03]" loading="lazy" />
        <span className="absolute inset-0 grid place-items-center bg-slate-900/0 text-white opacity-0 transition group-hover:bg-slate-900/30 group-hover:opacity-100">
          <ZoomIn className={small ? "h-5 w-5" : "h-7 w-7"} />
        </span>
        {badge}
      </button>
    )
  }
  return (
    <a
      href={file.url ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="relative flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center hover:bg-slate-100 dark:hover:bg-white/5 transition"
    >
      {badge}
      <FileText className={small ? "h-7 w-7 text-rose-500" : "h-10 w-10 text-rose-500"} strokeWidth={1.5} />
      {!small && <span className="line-clamp-2 break-all text-xs font-medium text-slate-600">{file.name}</span>}
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600">
        <ExternalLink className="h-3.5 w-3.5" /> PDF
      </span>
    </a>
  )
}

export function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
      <span className="mt-0.5 text-slate-400 shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
        <div className="mt-0.5 text-sm font-medium text-slate-800 break-words">{children}</div>
      </div>
    </div>
  )
}

// Гэрээний хуудсуудыг бүтэн дэлгэцээр: сум/товчлуураар шилжих, томруулах, татах
export function Lightbox({ images, index, onIndex, onClose }: {
  images: { url: string; name: string }[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
}) {
  const [zoom, setZoom] = useState(false)
  const go = useCallback(
    (delta: number) => {
      setZoom(false)
      onIndex((index + delta + images.length) % images.length)
    },
    [index, images.length, onIndex]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowRight") go(1)
      if (e.key === "ArrowLeft") go(-1)
    }
    document.addEventListener("keydown", onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [go, onClose])

  const img = images[index]
  const tool = "grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 transition"
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-950/95" role="dialog" aria-modal="true" aria-label="Гэрээний хуудас">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums">
          {index + 1} / {images.length}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setZoom((z) => !z)} aria-label={zoom ? "Жижигрүүлэх" : "Томруулах"} className={tool}>
            {zoom ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
          </button>
          <a href={img.url} download={img.name} target="_blank" rel="noopener noreferrer" aria-label="Татах" className={tool}>
            <Download className="h-5 w-5" />
          </a>
          <button type="button" onClick={onClose} aria-label="Хаах" className={tool}>
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className={`relative flex-1 min-h-0 ${zoom ? "overflow-auto" : "flex items-center justify-center overflow-hidden"} px-4`} onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img
          src={img.url}
          alt={img.name}
          onClick={() => setZoom((z) => !z)}
          className={zoom ? "mx-auto max-w-none w-[180%] sm:w-[140%] cursor-zoom-out" : "max-h-full max-w-full object-contain rounded-lg cursor-zoom-in"}
        />
        {images.length > 1 && !zoom && (
          <>
            <button type="button" aria-label="Өмнөх хуудас" onClick={() => go(-1)} className={`${tool} absolute left-3 top-1/2 -translate-y-1/2 h-11 w-11`}>
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button type="button" aria-label="Дараах хуудас" onClick={() => go(1)} className={`${tool} absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11`}>
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto no-scrollbar px-4 py-3">
          {images.map((im, i) => (
            <button
              key={im.url}
              type="button"
              onClick={() => { setZoom(false); onIndex(i) }}
              aria-label={`${i + 1}-р хуудас`}
              className={`h-14 w-11 shrink-0 overflow-hidden rounded-md border-2 transition ${i === index ? "border-orange-500" : "border-transparent opacity-50 hover:opacity-100"}`}
            >
              <img src={im.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  )
}

// Хуудсуудыг бүтэн дэлгэцээр харах төлөв (үндсэн болон сунгалтын хуудас тус тусдаа цуврал)
export function useContractViewer() {
  const [viewer, setViewer] = useState<{ images: Image[]; index: number } | null>(null)
  const close = useCallback(() => setViewer(null), [])
  const setIndex = useCallback((index: number) => setViewer((v) => (v ? { ...v, index } : v)), [])
  const open = useCallback((files: FileWithUrl[], file?: FileWithUrl) => {
    const images = toImages(files)
    const index = file ? images.findIndex((img) => img.url === file.url) : 0
    if (images.length && index >= 0) setViewer({ images, index })
  }, [])
  const element = viewer && viewer.images[viewer.index] ? (
    <Lightbox images={viewer.images} index={viewer.index} onIndex={setIndex} onClose={close} />
  ) : null
  return { open, element }
}

export function ContractPages({ files, onOpen, className = "" }: {
  files: FileWithUrl[]
  onOpen: (files: FileWithUrl[], file?: FileWithUrl) => void
  className?: string
}) {
  const hasImages = toImages(files).length > 0
  return (
    <section className={`bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-8 ${className}`}>
      <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-100">
        <h2 className="text-base font-semibold text-slate-900">
          Гэрээний хуудсууд <span className="ml-1 text-sm font-normal text-slate-400">{files.length}</span>
        </h2>
        {hasImages && (
          <button type="button" onClick={() => onOpen(files)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-orange-600 hover:text-orange-700">
            <Maximize2 className="h-4 w-4" /> Томоор харах
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {files.map((f, i) => (
          <PageTile key={f.path} file={f} number={i + 1} onOpen={() => onOpen(files, f)} />
        ))}
      </div>
    </section>
  )
}

type ExtensionWithUrls = Omit<ContractExtension, "files"> & { files: FileWithUrl[] }

// Анхны гэрээ болон сунгалт бүрийн хугацаа, нэмэлт гэрээний хуудсууд
export function ExtensionHistory({ extensions, startDate, originalEnd, onOpen }: {
  extensions: ExtensionWithUrls[]
  startDate: string
  originalEnd: string
  onOpen: (files: FileWithUrl[], file?: FileWithUrl) => void
}) {
  if (extensions.length === 0) return null
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-8">
      <div className="flex items-center gap-2 pb-3 mb-5 border-b border-slate-100">
        <History className="h-4 w-4 text-slate-400" />
        <h2 className="text-base font-semibold text-slate-900">
          Сунгалтын түүх <span className="ml-1 text-sm font-normal text-slate-400">{extensions.length} удаа</span>
        </h2>
      </div>
      <ol className="relative space-y-6 border-l-2 border-slate-100 ml-2 pl-6">
        {[...extensions].reverse().map((e, idx) => (
          <li key={e.id} className="relative">
            <span className="absolute -left-[33px] top-1 grid h-4 w-4 place-items-center rounded-full bg-orange-500 ring-4 ring-white dark:ring-slate-900" />
            <p className="text-sm font-semibold text-slate-900">
              {extensions.length - idx}-р сунгалт
              <span className="ml-2 text-xs font-normal text-slate-400">{formatDate(e.created_at.slice(0, 10))}</span>
            </p>
            <p className="mt-0.5 text-sm text-slate-600 tabular-nums">
              {formatDate(e.previous_end_date)} → <span className="font-semibold text-slate-800">{formatDate(e.new_end_date)}</span>
            </p>
            {e.note && <p className="mt-1 text-sm text-slate-500 whitespace-pre-wrap">{e.note}</p>}
            {e.files.length > 0 && (
              <div className="mt-3 grid grid-cols-4 sm:grid-cols-6 gap-2">
                {e.files.map((f, i) => (
                  <PageTile key={f.path} file={f} number={i + 1} small onOpen={() => onOpen(e.files, f)} />
                ))}
              </div>
            )}
          </li>
        ))}
        <li className="relative">
          <span className="absolute -left-[33px] top-1 grid h-4 w-4 place-items-center rounded-full bg-slate-300 ring-4 ring-white dark:ring-slate-900" />
          <p className="text-sm font-semibold text-slate-900">Анхны гэрээ</p>
          <p className="mt-0.5 text-sm text-slate-600 tabular-nums">
            {formatDate(startDate)} → {formatDate(originalEnd)}
          </p>
        </li>
      </ol>
    </section>
  )
}
