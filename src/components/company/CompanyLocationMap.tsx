"use client"

import "leaflet/dist/leaflet.css"
import { useEffect, useRef } from "react"
import type { Map as LeafletMap } from "leaflet"
import { addOsmTiles, loadLeaflet, pinIcon } from "@/lib/osmMap"

// Компанийн профайл дээр байршлыг харуулах жижиг газрын зураг (зөвхөн харах)
export default function CompanyLocationMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let map: LeafletMap | null = null

    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current) return
        map = L.map(containerRef.current, { scrollWheelZoom: false, zoomControl: false }).setView([lat, lng], 16)
        L.control.zoom({ position: "bottomright" }).addTo(map)
        addOsmTiles(L, map)
        L.marker([lat, lng], { icon: pinIcon(L), keyboard: false, title: label }).addTo(map)
      })
      .catch(() => {})

    return () => {
      cancelled = true
      map?.remove()
    }
  }, [lat, lng, label])

  return (
    <div className="relative isolate overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-48 w-full" aria-label={`${label} байршил газрын зураг дээр`} />
    </div>
  )
}
