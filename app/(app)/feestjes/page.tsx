'use client'
import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { formatDatumKort } from '@/lib/format'

type Evenement = { id: number; naam: string; token: string; actief: number; created_at: string; aantal_gasten: number; aantal_fotos: number; url: string; gedeeld: boolean; mag_beheren: boolean; eigenaar_naam: string }
type Gast = { id: number; weergavenaam: string; created_at: string; aantal_fotos: number }
type Foto = { id: number; originele_naam: string; mime: string; grootte: number; gast_id: number; gast: string }

export default function FeestjesPage() {
  const [lijst, setLijst] = useState<Evenement[]>([])
  const [laden, setLaden] = useState(true)
  const [nieuw, setNieuw] = useState('')
  const [bezig, setBezig] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const [galerij, setGalerij] = useState<number | null>(null)
  const [helpers, setHelpers] = useState<number | null>(null)

  const laad = useCallback(async () => {
    const r = await fetch('/api/evenement')
    if (r.ok) setLijst((await r.json()).evenementen)
    setLaden(false)
  }, [])
  useEffect(() => { laad() }, [laad])

  async function maak(e: React.FormEvent) {
    e.preventDefault(); if (!nieuw.trim()) return
    setBezig(true)
    try {
      const r = await fetch('/api/evenement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: nieuw }) })
      if (r.ok) { setNieuw(''); await laad(); const d = await r.json(); setOpen(d.id) }
    } finally { setBezig(false) }
  }
  async function toggle(ev: Evenement) {
    await fetch(`/api/evenement/${ev.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actief: ev.actief ? 0 : 1 }) })
    laad()
  }
  async function wis(ev: Evenement) {
    if (!confirm(`"${ev.naam}" verwijderen? Álle gasten en hun foto's worden definitief gewist.`)) return
    await fetch(`/api/evenement/${ev.id}`, { method: 'DELETE' })
    laad()
  }

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">🎉 Feestjes</h1>
      <p className="text-sm text-gray-500 mb-5">Laat gasten via één link/QR hun foto&apos;s en filmpjes uploaden — zonder account. Iedere gast ziet alleen de eigen uploads; jij verzamelt alles.</p>

      <form onSubmit={maak} className="flex gap-2 mb-6">
        <input value={nieuw} onChange={e => setNieuw(e.target.value)} placeholder="Naam van het feestje (bijv. Verjaardag Anna)" className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
        <button type="submit" disabled={bezig || !nieuw.trim()} className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-medium rounded-lg px-4 text-sm">Aanmaken</button>
      </form>

      {laden ? <div className="text-gray-500 text-sm py-8 text-center">Laden…</div>
        : lijst.length === 0 ? <div className="text-gray-500 text-sm py-10 text-center bg-gray-900 border border-gray-800 rounded-2xl">Nog geen feestjes. Maak er hierboven een aan.</div>
        : (
          <div className="space-y-3">
            {lijst.map(ev => (
              <div key={ev.id} className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{ev.naam} {ev.actief ? '' : <span className="text-xs text-red-400">· gesloten</span>}
                      {ev.gedeeld && <span className="ml-2 text-[11px] bg-sky-500/20 text-sky-300 rounded px-1.5 py-0.5">gedeeld door {ev.eigenaar_naam}</span>}
                    </div>
                    <div className="text-xs text-gray-500">{ev.aantal_gasten} gast{ev.aantal_gasten === 1 ? '' : 'en'} · {ev.aantal_fotos} foto&apos;s · aangemaakt {formatDatumKort(ev.created_at)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button onClick={() => { setOpen(open === ev.id ? null : ev.id); setGalerij(null); setHelpers(null) }} className="text-xs bg-amber-600 hover:bg-amber-500 text-white rounded-lg px-3 py-1.5 font-medium">Link &amp; QR</button>
                    <button onClick={() => { setGalerij(galerij === ev.id ? null : ev.id); setOpen(null); setHelpers(null) }} className="text-xs bg-amber-600 hover:bg-amber-500 text-white rounded-lg px-3 py-1.5 font-medium">📷 Foto&apos;s bekijken</button>
                    <a href={`/api/evenement/${ev.id}/zip`} className="text-xs bg-gray-800 hover:bg-gray-700 rounded-lg px-3 py-1.5 font-medium" title="Alle foto's als zip">⬇️ Verzamel alles</a>
                    {ev.mag_beheren && <>
                      <button onClick={() => { setHelpers(helpers === ev.id ? null : ev.id); setOpen(null); setGalerij(null) }} className="text-xs bg-gray-800 hover:bg-gray-700 rounded-lg px-3 py-1.5 font-medium">👥 Helpers</button>
                      <button onClick={() => toggle(ev)} className="text-xs bg-gray-800 hover:bg-gray-700 rounded-lg px-3 py-1.5 font-medium">{ev.actief ? 'Sluiten' : 'Openen'}</button>
                      <button onClick={() => wis(ev)} className="text-xs bg-gray-800 hover:bg-red-900/50 hover:text-red-300 rounded-lg px-3 py-1.5 font-medium">Verwijder</button>
                    </>}
                  </div>
                </div>
                {open === ev.id && <Detail ev={ev} />}
                {galerij === ev.id && <Galerij ev={ev} />}
                {helpers === ev.id && <Helpers ev={ev} />}
              </div>
            ))}
          </div>
        )}
    </div>
  )
}

function Detail({ ev }: { ev: Evenement }) {
  const [qr, setQr] = useState('')
  const [gasten, setGasten] = useState<Gast[] | null>(null)
  const [kopie, setKopie] = useState(false)
  // Absolute link (publiek indien ingesteld, anders deze host als terugval).
  const link = ev.url.startsWith('http') ? ev.url : (typeof window !== 'undefined' ? window.location.origin + ev.url : ev.url)

  useEffect(() => { QRCode.toDataURL(link, { width: 240, margin: 1 }).then(setQr).catch(() => setQr('')) }, [link])

  async function laadGasten() {
    const r = await fetch(`/api/evenement/${ev.id}`)
    if (r.ok) setGasten((await r.json()).gasten)
  }

  return (
    <div className="mt-4 pt-4 border-t border-gray-800 grid sm:grid-cols-[auto_1fr] gap-4 items-start">
      <div className="text-center">
        {qr ? <img src={qr} alt="QR-code" className="w-40 h-40 rounded-lg bg-white p-1 mx-auto" /> : <div className="w-40 h-40 rounded-lg bg-gray-800 animate-pulse mx-auto" />}
        <div className="text-[11px] text-gray-500 mt-1">Scan om mee te doen</div>
      </div>
      <div className="space-y-2 min-w-0">
        <div className="text-xs text-gray-400">Deel deze link met je gasten:</div>
        <div className="flex gap-2">
          <input readOnly value={link} onFocus={e => e.target.select()} className="flex-1 bg-gray-800 border border-gray-700 rounded-md px-2 py-1.5 text-xs" />
          <button onClick={async () => { try { await navigator.clipboard.writeText(link); setKopie(true); setTimeout(() => setKopie(false), 1500) } catch { /* nvt */ } }} className="text-xs bg-gray-700 hover:bg-gray-600 rounded-md px-2 py-1 whitespace-nowrap">{kopie ? '✓ Gekopieerd' : 'Kopieer'}</button>
        </div>
        {!ev.url.startsWith('http') && <div className="text-[11px] text-amber-400">Let op: dit is een intern adres. Zet <code>SHARE_PUBLIC_URL</code> zodat de link ook op telefoons van gasten werkt.</div>}

        <button onClick={laadGasten} className="text-xs text-gray-400 hover:text-white underline mt-1">{gasten ? 'Gasten vernieuwen' : 'Bekijk gasten'}</button>
        {gasten && (
          <div className="space-y-1">
            {gasten.length === 0 ? <div className="text-xs text-gray-500">Nog geen gasten.</div> : gasten.map(g => (
              <div key={g.id} className="flex items-center justify-between text-xs bg-gray-800/60 rounded px-2 py-1">
                <span className="truncate">👤 {g.weergavenaam}</span><span className="text-gray-400 shrink-0">{g.aantal_fotos} foto&apos;s</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// Helpers beheren: feestje delen met bestaande accounts (eigenaar/beheerder).
function Helpers({ ev }: { ev: Evenement }) {
  type Helper = { id: number; gebruiker_id: number; weergavenaam: string; email: string | null }
  const [helpers, setHelpers] = useState<Helper[]>([])
  const [ontvanger, setOntvanger] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)

  const laad = useCallback(async () => {
    const r = await fetch(`/api/evenement/${ev.id}/deel`)
    if (r.ok) setHelpers((await r.json()).helpers)
  }, [ev.id])
  useEffect(() => { laad() }, [laad])

  async function deel() {
    if (!ontvanger.trim()) return
    setBezig(true); setFout('')
    try {
      const r = await fetch(`/api/evenement/${ev.id}/deel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ontvanger }) })
      const d = await r.json()
      if (!r.ok) { setFout(d.error || 'Kon niet delen'); return }
      setOntvanger(''); await laad()
    } finally { setBezig(false) }
  }
  async function verwijder(h: Helper) {
    await fetch(`/api/evenement/${ev.id}/deel`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gebruiker_id: h.gebruiker_id }) })
    laad()
  }

  return (
    <div className="mt-4 pt-4 border-t border-gray-800 space-y-3">
      <div className="text-sm font-medium">👥 Helpers</div>
      <p className="text-xs text-gray-500">Deel dit feestje met iemand die een <b>account</b> heeft (maak die eerst aan bij Beheer → Personen). Een helper kan de foto&apos;s bekijken en verzamelen, maar het feestje niet verwijderen of sluiten.</p>
      <div className="flex gap-2">
        <input value={ontvanger} onChange={e => setOntvanger(e.target.value)} placeholder="Naam of e-mail van de helper" className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" onKeyDown={e => { if (e.key === 'Enter') deel() }} />
        <button onClick={deel} disabled={bezig || !ontvanger.trim()} className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-medium rounded-lg px-4 text-sm">Deel</button>
      </div>
      {fout && <div className="text-sm text-red-400">{fout}</div>}
      <div className="space-y-1">
        {helpers.length === 0 ? <div className="text-xs text-gray-500">Nog met niemand gedeeld.</div> : helpers.map(h => (
          <div key={h.id} className="flex items-center justify-between text-sm bg-gray-800/60 rounded-lg px-3 py-1.5">
            <span className="truncate">👤 {h.weergavenaam}{h.email ? <span className="text-gray-500"> · {h.email}</span> : null}</span>
            <button onClick={() => verwijder(h)} className="text-xs text-gray-400 hover:text-red-300 underline shrink-0">Intrekken</button>
          </div>
        ))}
      </div>
    </div>
  )
}

// Inline foto-galerij voor de host — bekijken zonder downloaden.
function Galerij({ ev }: { ev: Evenement }) {
  const [fotos, setFotos] = useState<Foto[] | null>(null)
  const [actief, setActief] = useState<number | null>(null) // index in de platte lijst voor de lightbox
  const src = (fotoId: number) => `/api/evenement/${ev.id}/foto/${fotoId}`

  useEffect(() => {
    fetch(`/api/evenement/${ev.id}/fotos`).then(r => r.json()).then(d => setFotos(d.fotos || [])).catch(() => setFotos([]))
  }, [ev.id])

  useEffect(() => {
    if (actief == null) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActief(null)
      else if (e.key === 'ArrowRight') setActief(i => (i == null ? i : Math.min((fotos?.length || 1) - 1, i + 1)))
      else if (e.key === 'ArrowLeft') setActief(i => (i == null ? i : Math.max(0, i - 1)))
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [actief, fotos])

  if (!fotos) return <div className="mt-4 pt-4 border-t border-gray-800 text-sm text-gray-500">Foto&apos;s laden…</div>
  if (fotos.length === 0) return <div className="mt-4 pt-4 border-t border-gray-800 text-sm text-gray-500">Nog geen foto&apos;s geüpload.</div>

  // Groeperen per gast (volgorde van de API: op gastnaam).
  const groepen: { gast: string; items: { foto: Foto; index: number }[] }[] = []
  fotos.forEach((foto, index) => {
    const laatste = groepen[groepen.length - 1]
    if (laatste && laatste.gast === foto.gast) laatste.items.push({ foto, index })
    else groepen.push({ gast: foto.gast, items: [{ foto, index }] })
  })

  const huidige = actief != null ? fotos[actief] : null

  return (
    <div className="mt-4 pt-4 border-t border-gray-800">
      <div className="text-sm font-medium mb-3">📷 Alle foto&apos;s ({fotos.length})</div>
      <div className="space-y-4">
        {groepen.map((grp, gi) => (
          <div key={gi}>
            <div className="text-xs text-gray-400 mb-1.5">👤 {grp.gast} · {grp.items.length}</div>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {grp.items.map(({ foto, index }) => (
                <button key={foto.id} onClick={() => setActief(index)} className="aspect-square bg-gray-800 rounded-lg overflow-hidden group">
                  {foto.mime.startsWith('image/')
                    ? <img src={src(foto.id)} alt={foto.originele_naam} loading="lazy" className="w-full h-full object-cover group-hover:opacity-80 transition-opacity" />
                    : foto.mime.startsWith('video/')
                      ? <div className="w-full h-full flex items-center justify-center text-2xl">🎬</div>
                      : <div className="w-full h-full flex items-center justify-center text-2xl">📄</div>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {huidige && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setActief(null)}>
          <button onClick={() => setActief(null)} className="absolute top-3 right-4 text-white/80 hover:text-white text-2xl">✕</button>
          {actief! > 0 && <button onClick={e => { e.stopPropagation(); setActief(actief! - 1) }} className="absolute left-3 text-white/80 hover:text-white text-4xl px-2">‹</button>}
          {actief! < fotos.length - 1 && <button onClick={e => { e.stopPropagation(); setActief(actief! + 1) }} className="absolute right-3 text-white/80 hover:text-white text-4xl px-2">›</button>}
          <div className="max-w-full max-h-full flex flex-col items-center" onClick={e => e.stopPropagation()}>
            {huidige.mime.startsWith('video/')
              ? <video src={src(huidige.id)} controls autoPlay className="max-w-full max-h-[80vh] rounded-lg" />
              : <img src={src(huidige.id)} alt={huidige.originele_naam} className="max-w-full max-h-[80vh] object-contain rounded-lg" />}
            <div className="mt-2 text-center text-xs text-white/70">👤 {huidige.gast} · {huidige.originele_naam} · {actief! + 1}/{fotos.length}
              <a href={src(huidige.id)} download className="ml-3 underline hover:text-white">download</a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
