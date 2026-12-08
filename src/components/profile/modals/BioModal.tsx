"use client"

import { X, UserRound } from "lucide-react"
import { useState } from "react"

type Props = {
  open: boolean
  value: string
  onSave: (value: string) => void
  onClose: () => void
}

function BioModalContent({
  value,
  onSave,
  onClose,
}: Props) {
  // Bio-ийн бичвэрийг удирдах state
  const [text, setText] = useState(value || "")


  // Текст хоосон эсвэл зөвхөн хоосон зайнууд байвал идэвхгүй болгох нөхцөл
  const isDisabled = !text.trim()

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 sm:p-4 animate-in fade-in duration-200">

      <div className="bg-white w-full max-w-3xl rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[92dvh] overflow-y-auto animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-300">

        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-xl font-bold flex items-center gap-2 text-gray-800">
            <UserRound size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Танилцуулга засах
          </h2>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition"
          >
            <X size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder="Өөрийн тухай товч танилцуулга бичнэ үү..."
            className="
              w-full
              border
              border-gray-200
              rounded-2xl
              p-4
              text-sm
              text-gray-800
              outline-none
              focus:border-orange-500
              resize-none
            "
          />
        </div>

        <div className="border-t border-gray-100 p-6 flex justify-end gap-3 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 border bg-white border-gray-300 text-gray-700 rounded-xl text-sm font-semibold transition hover:bg-gray-50"
          >
            Цуцлах
          </button>

          <button
            type="button"
            onClick={() => onSave(text)}
            disabled={isDisabled} // 👈 Текст хоосон үед идэвхгүй болно
            className="
              px-5
              py-2.5
              bg-orange-600
              hover:bg-orange-700
              disabled:bg-orange-400
              disabled:opacity-50
              disabled:cursor-not-allowed
              text-white
              font-bold
              rounded-xl
              text-sm
              transition-all
            "
          >
            Хадгалах
          </button>
        </div>

      </div>

    </div>
  )
}

// Модал нээгдэх бүрд дотоод state-ийг props-оос шинээр эхлүүлэхийн тулд зөвхөн нээлттэй үед mount хийнэ
export default function BioModal(props: Props) {
  if (!props.open) return null
  return <BioModalContent {...props} />
}
