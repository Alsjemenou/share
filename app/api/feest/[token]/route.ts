import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { huidigeGebruiker, maakToken, zetSessieCookie } from '@/lib/auth'
import { maakDeelToken } from '@/lib/deel'

export const runtime = 'nodejs'

type Ev = { id: number; naam: string; actief: number; eigenaar_id: number }
function haalEvenement(token: string): Ev | undefined {
  return getDb().prepare('SELECT id, naam, actief, eigenaar_id FROM evenement WHERE token = ?').get(token) as Ev | undefined
}

// Publieke info over het feestje + of de huidige sessie al meedoet.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const ev = haalEvenement(token)
  if (!ev) return NextResponse.json({ error: 'Dit feestje bestaat niet (meer).' }, { status: 404 })
  const g = await huidigeGebruiker()
  const meegedaan = !!(g && g.is_gast && g.evenement_id === ev.id)
  return NextResponse.json({ naam: ev.naam, actief: !!ev.actief, meegedaan, mijn_naam: meegedaan ? g!.weergavenaam : null })
}

// Meedoen: maakt een tijdelijke gast-identiteit (alleen een naam, geen wachtwoord)
// en zet de sessiecookie. Bij uitloggen vervalt de toegang tot de eigen foto's.
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const ev = haalEvenement(token)
  if (!ev) return NextResponse.json({ error: 'Dit feestje bestaat niet (meer).' }, { status: 404 })
  if (!ev.actief) return NextResponse.json({ error: 'Dit feestje is gesloten.' }, { status: 403 })

  const { naam } = await req.json()
  const weergave = String(naam || '').trim().slice(0, 60) || 'Gast'
  const db = getDb()
  const gebruikersnaam = `gast-${maakDeelToken(6)}`
  const r = db.prepare(`
    INSERT INTO gebruiker (gebruikersnaam, weergavenaam, is_admin, status, is_gast, evenement_id)
    VALUES (?, ?, 0, 'actief', 1, ?)
  `).run(gebruikersnaam, weergave, ev.id)

  const res = NextResponse.json({ ok: true, naam: weergave })
  zetSessieCookie(res, maakToken(Number(r.lastInsertRowid)))
  return res
}
