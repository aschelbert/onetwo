import { NextRequest, NextResponse } from 'next/server'
import { withAdminAuth, logAudit } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { getTenantSupabaseAdmin } from '@/lib/supabase/tenant-admin'

// Removes someone's authenticator so they can set a new one up at their next
// sign-in. For the person who has lost their phone: support confirms who they
// are, then a platform admin does this.
//
//   { scope: 'console', user_id }   an Admin Console user
//   { scope: 'building', email }    someone who signs in to the buildings app
export async function POST(req: NextRequest) {
  return withAdminAuth(async (_db, actorId, actorEmail) => {
    const body = await req.json().catch(() => ({}))
    const scope = body?.scope

    let authAdmin
    let userId: string
    let label: string

    if (scope === 'console') {
      if (typeof body.user_id !== 'string' || !body.user_id) return NextResponse.json({ error: 'Missing user_id' }, { status: 400 })
      if (body.user_id === actorId) return NextResponse.json({ error: 'Ask another platform admin to reset your own two-step sign-in.' }, { status: 400 })
      authAdmin = getSupabaseAdmin().auth.admin
      userId = body.user_id
      label = `console user ${userId}`
    } else if (scope === 'building') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (!email || !email.includes('@')) return NextResponse.json({ error: 'Enter the email they sign in with' }, { status: 400 })
      const tenant = getTenantSupabaseAdmin()
      const { data, error } = await tenant.rpc('user_id_for_email', { p_email: email })
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      if (typeof data !== 'string' || !data) return NextResponse.json({ error: 'No account signs in with that email' }, { status: 404 })
      userId = data
      authAdmin = tenant.auth.admin
      label = email
    } else {
      return NextResponse.json({ error: 'Unknown scope' }, { status: 400 })
    }

    const { data: listed, error: listError } = await authAdmin.mfa.listFactors({ userId })
    if (listError) return NextResponse.json({ error: listError.message }, { status: 500 })
    const factors = listed?.factors ?? []
    for (const factor of factors) {
      const { error } = await authAdmin.mfa.deleteFactor({ userId, id: factor.id })
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }

    await logAudit(actorEmail, 'rbac.permission_changed', scope === 'console' ? 'platform_user' : 'tenant_auth_user', userId, `Reset two-step sign-in for ${label} (${factors.length} authenticator${factors.length === 1 ? '' : 's'} removed)`)
    return NextResponse.json({ removed: factors.length })
  })
}
