# Hayat Dental Clinic

A React + TypeScript + Vite clinic-management starter with Supabase integration, role-aware navigation, patient/appointment/billing/staff/inventory screens, and a glassmorphism UI with motion effects.

## Requirements
- Node.js 20+
- A Supabase project

## Run locally
1. Open this folder in VS Code and run `npm install`.
2. Copy `.env.example` to `.env`, then add your Supabase Project URL and publishable/anon key.
3. For a fresh project, run migrations `001_initial_schema.sql` through `008_secure_owner_bootstrap.sql` in order. If earlier migrations already succeeded, run only the pending files; do not rerun migrations that already succeeded.
4. In Supabase **Authentication → URL Configuration**, set the Site URL to your website origin and add both that origin and `http://localhost:5173/appointment` to the redirect allow list.
5. Enable email sign-ups and keep **Confirm email** on under **Authentication → Providers → Email**. Email confirmation is required to safely activate the clinic owner account; appointment notifications are separate and use Resend.
6. Set the clinic owner's exact verified email as the `OWNER_EMAIL` secret under Supabase **Edge Functions → Secrets**. The first owner signs up normally, verifies that email, and signs in; the server grants initial owner access only to that account and only if no administrator exists.
7. Deploy the Edge Functions (steps below), then run `npm run dev`.

## Important setup
- The storage migration creates a private `patient-files` bucket and applies role-based storage policies.
- The workspace migration adds profile creation/update triggers, query indexes, and initial clinic settings. Every signup first receives only the `patient` role. Migration 006 lets staff applicants request a non-admin role and lets administrators approve or reject requests. Migration 007 grants authenticated table access while RLS continues to enforce row-level access. Migration 008 limits initial-owner promotion to a server-side function protected by the one-time setup code.
- Bootstrap a trusted clinic administrator only as described above. Do not expose a service-role key in the browser or grant clinic roles to untrusted accounts. The owner bootstrap Edge Function uses the server-only service role key and validates the confirmed owner email.
- Set up CAPTCHA and sensible Auth rate limits under **Authentication → Bot and Abuse Protection** before allowing public registration, and never enter an email address you do not control.
- Keep row-level security enabled. The migrations install role-based policies; check them against your actual staffing model before using real patient records.

## Patient signup, appointment booking, and email
- The shared **Create account** form offers **Patient**, **Clinic staff**, and **Clinic owner**. Patient accounts can book appointments. Staff signup creates a patient account and submits the selected staff role for administrator approval. Owner signup uses the normal account password; verified owner access is activated by a server-side bootstrap restricted to `OWNER_EMAIL` and the first administrator claim.
- A clinic administrator reviews staff requests in **Staff requests** and grants one of the available staff roles. Staff and owner/admin privileges are never granted from user metadata or an unverified public role choice.
- Clinic staff can also create appointments by choosing a patient from the **Appointments → Add appointment** form. They can confirm, reschedule, or cancel requests from **Manage**, and retry a notification with **Email patient**.
- Appointment emails are sent by the `send-appointment-email` Supabase Edge Function through Resend. Verify a sender domain in Resend, then set the function secrets and deploy:

  ```powershell
  npm install --save-dev supabase
  npx supabase login
  npx supabase link --project-ref YOUR_PROJECT_REF
  npx supabase functions deploy bootstrap-owner
  npx supabase secrets set OWNER_EMAIL=owner@your-verified-domain.com RESEND_API_KEY=YOUR_RESEND_API_KEY APPOINTMENT_FROM_EMAIL=appointments@your-verified-domain.com
  npx supabase functions deploy send-appointment-email
  ```

- Do not put the Resend key or Supabase service-role key in `.env` or browser code. The function uses the patient's verified email and sends only the appointment time, duration, and status (not the visit reason or clinical notes). Test request, confirmation, and cancellation emails before production.

## What is implemented
- Supabase client and session-aware sign-in/sign-out.
- Role-aware application shell and dashboard.
- Live patient, appointment, invoice, staff, and inventory list/create flows.
- Patient and dentist dropdowns for appointment creation; patient selection for invoices.
- Patient self-registration, patient-only role assignment, and self-service appointment requests without signup verification emails.
- Single-form patient/staff/owner account selection with approval-gated staff access and one-time initial-owner bootstrap.
- Appointment emails for patient or staff bookings, staff status changes, and rescheduling; clinic staff and patients can retry notifications (requires the Edge Function and Resend setup above).
- Editable JSON clinic settings backed by `clinic_settings`.
- Search and status filters on core lists.
- Invoice creation and printable invoice view.
- Responsive glass UI, Framer Motion transitions, CSS floating effects, hover lift/tilt.
- Initial PostgreSQL schema, indexes, constraints, RLS policies, and private storage policies.

## Important production work still required
This is a functional starter foundation, not a certified or fully audited healthcare information system. Before storing real patient data, have a qualified developer/security reviewer validate RLS and workflows, configure backups/PITR, retention and consent procedures, secure staff onboarding, test recovery, and review applicable Pakistan privacy, healthcare, tax, and payment requirements. Appointment email requires the separate Resend and Edge Function setup above. SMS/WhatsApp and online payment providers are not activated.

## Security notes
- Never put a Supabase service-role key in browser code.
- Keep patient documents in private storage and use short-lived signed URLs when implementing downloads.
- Restrict admin role assignment to trusted server-side processes.
- RLS is enabled on application tables. Review policies against your clinic's actual staff roles before production.
