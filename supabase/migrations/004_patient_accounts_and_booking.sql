-- Patient self-service accounts and booking. Run after migrations 001-003.

alter table public.patients
  add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

drop policy if exists "patients read own record" on public.patients;
create policy "patients read own record"
on public.patients for select to authenticated
using (auth_user_id = auth.uid());

drop policy if exists "patients read own appointments" on public.appointments;
create policy "patients read own appointments"
on public.appointments for select to authenticated
using (
  exists (
    select 1
    from public.patients p
    where p.id = appointments.patient_id
      and p.auth_user_id = auth.uid()
  )
);

create or replace function public.ayat_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  account_name text;
  account_phone text;
begin
  account_name := nullif(trim(new.raw_user_meta_data ->> 'full_name'), '');
  account_phone := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');

  insert into public.profiles (id, full_name, phone)
  values (new.id, account_name, account_phone)
  on conflict (id) do nothing;

  if new.raw_user_meta_data ->> 'account_type' = 'patient' then
    if account_name is null or new.email is null then
      raise exception 'Patient accounts require a name and email address';
    end if;

    insert into public.user_roles (user_id, role)
    values (new.id, 'patient')
    on conflict (user_id) do nothing;

    insert into public.patients (auth_user_id, full_name, phone, email)
    values (new.id, account_name, account_phone, lower(new.email))
    on conflict (auth_user_id) do nothing;
  end if;

  return new;
end;
$$;

create or replace function public.book_patient_appointment(
  p_starts_at timestamptz,
  p_reason text,
  p_duration_minutes integer default 30
)
returns table (id uuid, starts_at timestamptz, status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  patient_record_id uuid;
  appointment_record public.appointments%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to request an appointment';
  end if;

  if not public.has_clinic_role(array['patient']) then
    raise exception 'Only patient accounts can request appointments';
  end if;

  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'Choose a future appointment time';
  end if;

  if p_duration_minutes is null or p_duration_minutes not between 5 and 480 then
    raise exception 'Appointment duration must be between 5 and 480 minutes';
  end if;

  if p_reason is not null and length(trim(p_reason)) > 500 then
    raise exception 'Visit reason must be 500 characters or fewer';
  end if;

  select p.id into patient_record_id
  from public.patients p
  where p.auth_user_id = auth.uid();

  if patient_record_id is null then
    raise exception 'Patient profile not found; contact the clinic';
  end if;

  insert into public.appointments (patient_id, starts_at, duration_minutes, reason, status, created_by)
  values (patient_record_id, p_starts_at, p_duration_minutes, nullif(trim(p_reason), ''), 'scheduled', auth.uid())
  returning * into appointment_record;

  return query select appointment_record.id, appointment_record.starts_at, appointment_record.status;
end;
$$;

revoke all on function public.book_patient_appointment(timestamptz, text, integer) from public, anon;
grant execute on function public.book_patient_appointment(timestamptz, text, integer) to authenticated;
