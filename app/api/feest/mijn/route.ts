import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'

export const runtime = 'nodejs'

// De eigen geüploade foto's van de gast in deze sessie (voor de galerij).
export async function GET() {
  const g = await huidigeGebruiker()
  if (!g || !g.is_gast) return nietIngelogd()
  const db = getDb()
  const fotos = db.prepare(`
    SELECT id, originele_naam, mime, grootte, created_at
    FROM bestand WHERE eigenaar_id = ? ORDER BY created_at DESC
  `).all(g.id)
  return NextResponse.json({ fotos })
}
