import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { Readable } from 'stream'
import archiver from 'archiver'
import { getDb, BESTAND_DIR, opslagBeschikbaar } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'
import { magEvenementZien } from '@/lib/deel'

export const runtime = 'nodejs'

// Alle foto's van een feestje als één zip, per gast in een eigen submap.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  if (!opslagBeschikbaar()) return NextResponse.json({ error: 'Opslag tijdelijk niet beschikbaar.' }, { status: 503 })
  const { id } = await params
  if (!magEvenementZien(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  const db = getDb()
  const ev = db.prepare('SELECT naam FROM evenement WHERE id = ?').get(Number(id)) as { naam: string } | undefined
  if (!ev) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })

  const rijen = db.prepare(`
    SELECT b.id, b.eigenaar_id, b.opgeslagen_naam, b.originele_naam, u.weergavenaam AS gast
    FROM bestand b JOIN gebruiker u ON u.id = b.eigenaar_id
    WHERE u.evenement_id = ? ORDER BY u.weergavenaam, b.created_at
  `).all(Number(id)) as { id: number; eigenaar_id: number; opgeslagen_naam: string; originele_naam: string; gast: string }[]
  if (rijen.length === 0) return NextResponse.json({ error: 'Nog geen foto\'s geüpload.' }, { status: 404 })

  const veiligMap = (s: string) => (s || 'gast').replace(/[^\w.\- ]+/g, '_')
  const gezien = new Set<string>()
  const archive = archiver('zip', { zlib: { level: 0 } })
  for (const r of rijen) {
    const absPad = path.join(BESTAND_DIR, String(r.eigenaar_id), path.basename(r.opgeslagen_naam))
    if (!fs.existsSync(absPad)) continue
    let naam = `${veiligMap(r.gast)}/${r.originele_naam}`
    let n = 2
    while (gezien.has(naam.toLowerCase())) {
      const ext = path.extname(r.originele_naam)
      naam = `${veiligMap(r.gast)}/${r.originele_naam.slice(0, r.originele_naam.length - ext.length)} (${n})${ext}`
      n++
    }
    gezien.add(naam.toLowerCase())
    archive.file(absPad, { name: naam })
  }
  archive.finalize()

  const zipNaam = `${veiligMap(ev.naam)}.zip`
  const web = Readable.toWeb(archive as unknown as Readable) as unknown as ReadableStream
  return new NextResponse(web, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${zipNaam.replace(/[^\x20-\x7E]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(zipNaam)}`,
      'Cache-Control': 'private, no-store',
    },
  })
}
