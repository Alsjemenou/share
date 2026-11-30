import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getDb, BESTAND_DIR } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'
import { magEvenementZien, magEvenementBeheren } from '@/lib/deel'

export const runtime = 'nodejs'

// Detail + gasten (met foto-aantal per gast) voor host of helper.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  if (!magEvenementZien(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  const db = getDb()
  const ev = db.prepare('SELECT id, naam, token, actief, created_at FROM evenement WHERE id = ?').get(Number(id))
  const gasten = db.prepare(`
    SELECT u.id, u.weergavenaam, u.created_at,
           (SELECT COUNT(*) FROM bestand b WHERE b.eigenaar_id = u.id) AS aantal_fotos
    FROM gebruiker u WHERE u.evenement_id = ? ORDER BY u.created_at DESC
  `).all(Number(id))
  return NextResponse.json({ evenement: ev, gasten })
}

// Naam of actief-status aanpassen (alleen eigenaar/beheerder).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  if (!magEvenementBeheren(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  const { naam, actief } = await req.json()
  const db = getDb()
  if (naam !== undefined) db.prepare('UPDATE evenement SET naam = ? WHERE id = ?').run(String(naam).trim(), Number(id))
  if (actief !== undefined) db.prepare('UPDATE evenement SET actief = ? WHERE id = ?').run(actief ? 1 : 0, Number(id))
  return NextResponse.json({ ok: true })
}

// Feestje verwijderen (alleen eigenaar/beheerder): alle gast-accounts + hun foto's mee.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  if (!magEvenementBeheren(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  const db = getDb()
  const gasten = db.prepare('SELECT id FROM gebruiker WHERE evenement_id = ?').all(Number(id)) as { id: number }[]
  for (const gast of gasten) {
    db.prepare('DELETE FROM gebruiker WHERE id = ?').run(gast.id) // bestanden cascaden mee
    try { fs.rmSync(path.join(BESTAND_DIR, String(gast.id)), { recursive: true, force: true }) } catch { /* al weg */ }
  }
  db.prepare('DELETE FROM evenement WHERE id = ?').run(Number(id))
  return NextResponse.json({ ok: true })
}
