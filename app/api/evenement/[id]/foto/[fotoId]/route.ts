import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import { getDb, BESTAND_DIR, opslagBeschikbaar } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'
import { serveerBestand } from '@/lib/bestandStream'

export const runtime = 'nodejs'

// Bekijk (inline) een foto van een feestje. Alleen de host van het feestje, en
// alleen foto's die bij een gast van dít feestje horen. Geen download-telling.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; fotoId: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  if (!opslagBeschikbaar()) return NextResponse.json({ error: 'Opslag tijdelijk niet beschikbaar.' }, { status: 503 })
  const { id, fotoId } = await params
  const db = getDb()

  const rij = db.prepare(`
    SELECT b.eigenaar_id, b.opgeslagen_naam, b.originele_naam, b.mime
    FROM bestand b
    JOIN gebruiker u ON u.id = b.eigenaar_id
    JOIN evenement e ON e.id = u.evenement_id
    WHERE b.id = ? AND e.id = ? AND e.eigenaar_id = ?
  `).get(Number(fotoId), Number(id), g.id) as
    | { eigenaar_id: number; opgeslagen_naam: string; originele_naam: string; mime: string }
    | undefined
  if (!rij) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })

  const absPad = path.join(BESTAND_DIR, String(rij.eigenaar_id), path.basename(rij.opgeslagen_naam))
  return serveerBestand(req, absPad, { mime: rij.mime, naam: rij.originele_naam, alsBijlage: false })
}
