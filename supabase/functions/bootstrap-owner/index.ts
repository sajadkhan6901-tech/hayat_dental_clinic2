import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders })
  }

  const authorization = request.headers.get('Authorization')
  const token = authorization?.replace(/^Bearer\s+/i, '')
  if (!token) {
    return Response.json({ error: 'Authentication required' }, { status: 401, headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const expectedOwnerEmail = Deno.env.get('OWNER_EMAIL')?.trim().toLowerCase()
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !expectedOwnerEmail) {
    return Response.json({ error: 'Secure owner setup is not configured. Contact the clinic administrator.' }, { status: 503, headers: corsHeaders })
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userResult, error: authError } = await userClient.auth.getUser(token)
  if (authError || !userResult.user) {
    return Response.json({ error: 'Invalid or expired session' }, { status: 401, headers: corsHeaders })
  }
  if (userResult.user.email?.trim().toLowerCase() !== expectedOwnerEmail) {
    return Response.json({ error: 'This account is not eligible for clinic owner activation.' }, { status: 403, headers: corsHeaders })
  }
  if (!userResult.user.email_confirmed_at) {
    return Response.json({ error: 'Verify the clinic owner email before activating owner access.' }, { status: 403, headers: corsHeaders })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: claimed, error: claimError } = await adminClient.rpc('claim_initial_super_admin', {
    p_user_id: userResult.user.id,
  })
  if (claimError) {
    console.error('Unable to complete initial owner setup', claimError)
    return Response.json(
      { error: 'Owner setup could not be completed' },
      { status: 500, headers: corsHeaders },
    )
  }
  if (!claimed) {
    return Response.json({ error: 'An administrator is already configured or this account is not eligible' }, { status: 409, headers: corsHeaders })
  }

  return Response.json({ role: 'super_admin' }, { headers: corsHeaders })
})
