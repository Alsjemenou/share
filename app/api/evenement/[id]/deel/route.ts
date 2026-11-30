import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'
import { magEvenementBeheren } from '@/lib/deel'

export const runtime = 'nodejs'

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

// Helpers (gedeelde accounts) van een feestje — alleen voor eigenaar/beheerder.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  if (!magEvenementBeheren(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  const db = getDb()
  const helpers = db.prepare(`
    SELECT ed.id, u.id AS gebruiker_id, u.weergavenaam, u.email
    FROM evenement_deel ed JOIN gebruiker u ON u.id = ed.gebruiker_id
    WHERE ed.evenement_id = ? ORDER BY u.weergavenaam COLLATE NOCASE
  `).all(Number(id))
  return NextResponse.json({ helpers })
}

// Feestje delen met een bestaand account (op naam of e-mail). Geen nieuwe accounts:
// de host maakt die vooraf aan bij Beheer → Personen.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  if (!magEvenementBeheren(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })

  const { ontvanger } = await req.json()
  const invoer = String(ontvanger || '').trim()
  if (!invoer) return NextResponse.json({ error: 'Vul een naam of e-mailadres in' }, { status: 400 })
  const db = getDb()
  const email = isEmail(invoer) ? invoer : null
  const account = db.prepare(
    "SELECT id, weergavenaam FROM gebruiker WHERE (email = ? COLLATE NOCASE OR gebruikersnaam = ?) AND is_gast = 0 AND status = 'actief'"
  ).get(email, invoer) as { id: number; weergavenaam: string } | undefined
  if (!account) return NextResponse.json({ error: 'Geen account gevonden. Maak de helper eerst aan bij Beheer → Personen.' }, { status: 404 })

  const ev = db.prepare('SELECT eigenaar_id FROM evenement WHERE id = ?').get(Number(id)) as { eigenaar_id: number }
  if (account.id === ev.eigenaar_id) return NextResponse.json({ error: 'Dit is de eigenaar al.' }, { status: 400 })

  db.prepare('INSERT OR IGNORE INTO evenement_deel (evenement_id, gebruiker_id, gedeeld_door) VALUES (?, ?, ?)')
    .run(Number(id), account.id, g.id)
  return NextResponse.json({ ok: true, weergavenaam: account.weergavenaam })
}

// Delen intrekken.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { id } = await params
  if (!magEvenementBeheren(g, Number(id))) return NextResponse.json({ error: 'Niet gevonden' }, { status: 404 })
  const { gebruiker_id } = await req.json()
  getDb().prepare('DELETE FROM evenement_deel WHERE evenement_id = ? AND gebruiker_id = ?').run(Number(id), Number(gebruiker_id))
  return NextResponse.json({ ok: true })
}
