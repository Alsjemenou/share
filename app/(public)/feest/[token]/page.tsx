'use client'
import { use, useCallback, useEffect, useState } from 'react'
import Uploader from '@/components/Uploader'
import { bestandIcoon } from '@/lib/format'

type Info = { naam: string; actief: boolean; meegedaan: boolean; mijn_naam: string | null }
type Foto = { id: number; originele_naam: string; mime: string; grootte: number; created_at: string }

export default function FeestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const [info, setInfo] = useState<Info | null>(null)
  const [laden, setLaden] = useState(true)
  const [fout, setFout] = useState('')
  const [naam, setNaam] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fotos, setFotos] = useState<Foto[]>([])

  const laadInfo = useCallback(async () => {
    const r = await fetch(`/api/feest/${token}`)
    const d = await r.json()
    if (!r.ok) { setFout(d.error || 'Dit feestje werkt niet.'); setLaden(false); return }
    setInfo(d); setLaden(false)
  }, [token])

  const laadFotos = useCallback(async () => {
    const r = await fetch('/api/feest/mijn')
    if (r.ok) setFotos((await r.json()).fotos)
  }, [])

  useEffect(() => { laadInfo() }, [laadInfo])
  useEffect(() => { if (info?.meegedaan) laadFotos() }, [info?.meegedaan, laadFotos])

  async function doeMee(e: React.FormEvent) {
    e.preventDefault()
    setBezig(true); setFout('')
    try {
      const r = await fetch(`/api/feest/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam }) })
      const d = await r.json()
      if (!r.ok) { setFout(d.error || 'Kon niet meedoen'); return }
      await laadInfo()
    } finally { setBezig(false) }
  }
  async function verwijder(f: Foto) {
    if (!confirm('Deze foto verwijderen?')) return
    await fetch('/api/bestanden', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: f.id }) })
    laadFotos()
  }
  async function uitloggen() {
    await fetch('/api/auth/logout', { method: 'POST' })
    setFotos([]); setNaam('')
    await laadInfo()
  }

  const Kaart = ({ children, breed = false }: { children: React.ReactNode; breed?: boolean }) => (
    <div className={`w-full ${breed ? 'max-w-xl' : 'max-w-sm'}`}>
      <div className="text-center mb-5"><div className="text-4xl mb-2">🎉</div><h1 className="text-xl font-bold text-amber-400">{info?.naam || 'Feestje'}</h1></div>
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">{children}</div>
    </div>
  )

  if (laden) return <Kaart><div className="text-center text-gray-500 text-sm py-4">Laden…</div></Kaart>
  if (fout && !info) return <Kaart><div className="text-center"><div className="text-3xl mb-2">🚫</div><div className="text-sm text-gray-300">{fout}</div></div></Kaart>

  // Nog niet meegedaan → naam vragen (geen wachtwoord).
  if (!info?.meegedaan) {
    if (!info?.actief) return <Kaart><div className="text-center"><div className="text-3xl mb-2">🔒</div><div className="text-sm text-gray-300">Dit feestje is (nog) gesloten.</div></div></Kaart>
    return (
      <Kaart>
        <form onSubmit={doeMee} className="space-y-3">
          <p className="text-sm text-gray-400">Welkom! Vul je naam in en upload je foto&apos;s en filmpjes. Je ziet alleen je eigen uploads.</p>
          <input value={naam} onChange={e => setNaam(e.target.value)} placeholder="Je naam of bijnaam" autoFocus className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm" />
          {fout && <div className="text-sm text-red-400">{fout}</div>}
          <button type="submit" disabled={bezig || !naam.trim()} className="w-full bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2.5 text-sm">{bezig ? 'Even geduld…' : '🎉 Doe mee'}</button>
        </form>
      </Kaart>
    )
  }

  // Meegedaan → uploaden + eigen galerij.
  return (
    <Kaart breed>
      <div className="flex items-center justify-between mb-4">
        <div className="text-sm text-gray-400">Hoi <b className="text-gray-200">{info.mijn_naam}</b> 👋</div>
        <button onClick={uitloggen} className="text-xs text-gray-400 hover:text-white underline">Uitloggen</button>
      </div>

      <Uploader onKlaar={laadFotos} accept="image/*,video/*" />

      <div className="mt-5">
        <div className="text-sm font-medium mb-2">Mijn foto&apos;s &amp; filmpjes ({fotos.length})</div>
        {fotos.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">Nog niets geüpload. Kies hierboven je foto&apos;s of filmpjes.</p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {fotos.map(f => (
              <div key={f.id} className="relative group aspect-square bg-gray-800 rounded-lg overflow-hidden">
                {f.mime.startsWith('image/') ? (
                  <img src={`/api/bestand/${f.id}/download`} alt={f.originele_naam} className="w-full h-full object-cover" />
                ) : f.mime.startsWith('video/') ? (
                  <>
                    <video src={`/api/bestand/${f.id}/download`} muted preload="metadata" className="w-full h-full object-cover" />
                    <span className="absolute inset-0 flex items-center justify-center text-2xl pointer-events-none drop-shadow">▶️</span>
                  </>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-3xl">{bestandIcoon(f.mime, f.originele_naam)}</div>
                )}
                <button onClick={() => verwijder(f)} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity" title="Verwijderen">✕</button>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-gray-600 mt-3 text-center">Na uitloggen heb je geen toegang meer tot je uploads.</p>
      </div>
    </Kaart>
  )
}
