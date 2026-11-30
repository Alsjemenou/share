import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'

export const runtime = 'nodejs'

// Alle foto's van een feestje (host-only), met de gast erbij — voor de galerij.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  const db = getDb()
  if (!db.prepare('SELECT 1 FROM evenement WHERE id = ? AND eigenaar_id = ?').get(Number(id), g.id)) {
    return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  }
  const fotos = db.prepare(`
    SELECT b.id, b.originele_naam, b.mime, b.grootte, b.created_at,
           u.id AS gast_id, u.weergavenaam AS gast
    FROM bestand b JOIN gebruiker u ON u.id = b.eigenaar_id
    WHERE u.evenement_id = ? ORDER BY u.weergavenaam COLLATE NOCASE, b.created_at DESC
  `).all(Number(id))
  return NextResponse.json({ fotos })
}
