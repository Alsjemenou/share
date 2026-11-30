import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { huidigeGebruiker, nietIngelogd } from '@/lib/auth'
import { maakDeelToken } from '@/lib/deel'
import { appUrl } from '@/lib/mail'

export const runtime = 'nodejs'

// Lijst van feestjes van de ingelogde host, met aantal gasten en foto's.
export async function GET() {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const db = getDb()
  // Eigen feestjes + feestjes die als helper met mij gedeeld zijn.
  const rijen = db.prepare(`
    SELECT e.id, e.naam, e.token, e.actief, e.created_at, e.eigenaar_id,
           (SELECT weergavenaam FROM gebruiker WHERE id = e.eigenaar_id) AS eigenaar_naam,
           (SELECT COUNT(*) FROM gebruiker u WHERE u.evenement_id = e.id) AS aantal_gasten,
           (SELECT COUNT(*) FROM bestand b WHERE b.eigenaar_id IN (SELECT id FROM gebruiker WHERE evenement_id = e.id)) AS aantal_fotos
    FROM evenement e
    WHERE e.eigenaar_id = @me OR e.id IN (SELECT evenement_id FROM evenement_deel WHERE gebruiker_id = @me)
    ORDER BY e.created_at DESC
  `).all({ me: g.id }) as (Record<string, unknown> & { eigenaar_id: number })[]
  // Publieke URL (werkt ook op telefoons van gasten) als die geconfigureerd is.
  const evenementen = rijen.map(e => ({
    ...e,
    url: appUrl(`/feest/${e.token}`),
    gedeeld: e.eigenaar_id !== g.id,
    mag_beheren: e.eigenaar_id === g.id || !!g.is_admin,
  }))
  return NextResponse.json({ evenementen, publiek_ingesteld: !!process.env.SHARE_PUBLIC_URL })
}

// Nieuw feestje aanmaken.
export async function POST(req: NextRequest) {
  const g = await huidigeGebruiker()
  if (!g || g.is_gast) return nietIngelogd()
  const { naam } = await req.json()
  const schoon = String(naam || '').trim()
  if (!schoon) return NextResponse.json({ error: 'Geef het feestje een naam' }, { status: 400 })
  const db = getDb()
  const token = maakDeelToken()
  const r = db.prepare('INSERT INTO evenement (eigenaar_id, naam, token) VALUES (?, ?, ?)').run(g.id, schoon, token)
  return NextResponse.json({ id: Number(r.lastInsertRowid), token })
}
