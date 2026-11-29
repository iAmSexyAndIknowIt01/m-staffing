import type * as Leaflet from "leaflet"

// OpenStreetMap дээр суурилсан газрын зургийн туслах функцүүд (API key шаардахгүй).
// Leaflet нь `window`-д хандаж ачаалагддаг тул зөвхөн хөтөч дээр, useEffect дотроос дуудна.

export type LeafletModule = typeof Leaflet

// Улаанбаатарын төв (Сүхбаатарын талбай) — байршил сонгоогүй үед эндээс эхэлнэ
export const UB_CENTER: [number, number] = [47.9188, 106.9176]

export async function loadLeaflet(): Promise<LeafletModule> {
  const mod = await import("leaflet")
  return ((mod as { default?: LeafletModule }).default ?? mod) as LeafletModule
}

export function addOsmTiles(L: LeafletModule, map: Leaflet.Map) {
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
  }).addTo(map)
}

// Bundler-т Leaflet-ийн үндсэн тэмдгийн зураг олдохгүй тул өөрийн SVG тэмдгийг ашиглана
const PIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
<path d="M17 43s15-14.2 15-26A15 15 0 0 0 2 17c0 11.8 15 26 15 26z" fill="#f97316" stroke="#fff" stroke-width="2.5"/>
<circle cx="17" cy="17" r="5.5" fill="#fff"/></svg>`

export function pinIcon(L: LeafletModule) {
  return L.divIcon({
    className: "",
    html: `<div style="filter:drop-shadow(0 2px 3px rgba(15,23,42,.35))">${PIN_SVG}</div>`,
    iconSize: [34, 44],
    iconAnchor: [17, 43],
  })
}

export function googleMapsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`
}

export function hasCoords(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)
}
