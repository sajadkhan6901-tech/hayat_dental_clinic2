import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const staffRoles = new Set([
  'super_admin',
  'clinic_admin',
  'receptionist',
  'dentist',
  'dental_assistant',
])

const statusMessages: Record<string, { subject: string; heading: string; detail: string }> = {
  scheduled: {
    subject: 'Appointment request received',
    heading: 'Your request is awaiting confirmation',
    detail: 'The clinic has received your request. It is not confirmed yet; the clinic will contact you when it has reviewed the time.',
  },
  confirmed: {
    subject: 'Your appointment is confirmed',
    heading: 'Your appointment is confirmed',
    detail: 'The clinic has confirmed your appointment. We look forward to seeing you.',
  },
  checked_in: {
    subject: 'Appointment status update',
    heading: 'You are checked in',
    detail: 'The clinic has marked you as checked in.',
  },
  in_progress: {
    subject: 'Appointment status update',
    heading: 'Your appointment is in progress',
    detail: 'The clinic has updated your appointment status.',
  },
  completed: {
    subject: 'Appointment status update',
    heading: 'Your appointment is complete',
    detail: 'The clinic has marked your appointment as complete.',
  },
  cancelled: {
    subject: 'Appointment cancelled',
    heading: 'Your appointment was cancelled',
    detail: 'The clinic has cancelled this appointment. Please contact the clinic if you need help rescheduling.',
  },
  no_show: {
    subject: 'Appointment status update',
    heading: 'Appointment status update',
    detail: 'The clinic has updated your appointment status. Please contact the clinic if you have questions.',
  },
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!)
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
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('APPOINTMENT_FROM_EMAIL')
  if (!supabaseUrl || !supabaseAnonKey || !resendApiKey || !fromEmail) {
    return Response.json({ error: 'Appointment email is not configured. Contact the clinic administrator.' }, { status: 503, headers: corsHeaders })
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userResult, error: authError } = await supabase.auth.getUser(token)
  if (authError || !userResult.user) {
    return Response.json({ error: 'Invalid or expired session' }, { status: 401, headers: corsHeaders })
  }

  let appointmentId: string
  try {
    const body = await request.json()
    appointmentId = body.appointment_id
  } catch {
    return Response.json({ error: 'A valid appointment_id is required' }, { status: 400, headers: corsHeaders })
  }
  if (typeof appointmentId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(appointmentId)) {
    return Response.json({ error: 'A valid appointment_id is required' }, { status: 400, headers: corsHeaders })
  }

  const [{ data: appointment, error: appointmentError }, { data: roleRecord, error: roleError }] = await Promise.all([
    supabase.from('appointments').select('id,patient_id,starts_at,duration_minutes,status').eq('id', appointmentId).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', userResult.user.id).maybeSingle(),
  ])
  if (appointmentError || roleError) {
    return Response.json({ error: 'Unable to verify appointment access' }, { status: 500, headers: corsHeaders })
  }
  if (!appointment) {
    return Response.json({ error: 'Appointment not found or access denied' }, { status: 404, headers: corsHeaders })
  }

  const { data: patient, error: patientError } = await supabase
    .from('patients')
    .select('full_name,email,auth_user_id')
    .eq('id', appointment.patient_id)
    .maybeSingle()
  if (patientError || !patient || !patient.email) {
    return Response.json({ error: 'The patient email address is not available' }, { status: 422, headers: corsHeaders })
  }

  const isPatientOwner = roleRecord?.role === 'patient' && patient.auth_user_id === userResult.user.id
  if (!isPatientOwner && !staffRoles.has(roleRecord?.role ?? '')) {
    return Response.json({ error: 'You are not allowed to send this appointment update' }, { status: 403, headers: corsHeaders })
  }

  const message = statusMessages[appointment.status]
  if (!message) {
    return Response.json({ error: 'Unsupported appointment status' }, { status: 422, headers: corsHeaders })
  }

  const when = new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
  }).format(new Date(appointment.starts_at))
  const safeName = escapeHtml(patient.full_name)
  const safeWhen = escapeHtml(when)
  const statusLabel = appointment.status.replace(/_/g, ' ')
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [patient.email],
      subject: message.subject,
      text: `Hello ${patient.full_name},\n\n${message.detail}\n\nAppointment: ${when}\nDuration: ${appointment.duration_minutes} minutes\nStatus: ${statusLabel}\n\nHayat Dental Clinic`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#20474b"><h2>${message.heading}</h2><p>Hello ${safeName},</p><p>${message.detail}</p><p><strong>Appointment:</strong> ${safeWhen}<br><strong>Duration:</strong> ${appointment.duration_minutes} minutes<br><strong>Status:</strong> ${escapeHtml(statusLabel)}</p><p>Hayat Dental Clinic</p></div>`,
    }),
  })

  if (!response.ok) {
    const providerMessage = await response.text()
    console.error('Appointment email provider rejected the request', response.status, providerMessage)
    return Response.json({ error: 'Email could not be sent. Please try again or contact the clinic.' }, { status: 502, headers: corsHeaders })
  }

  return Response.json({ sent: true }, { headers: corsHeaders })
})
