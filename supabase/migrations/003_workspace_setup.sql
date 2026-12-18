-- Run after 001_initial_schema.sql and 002_storage_policies.sql.

create index if not exists patients_full_name_idx on public.patients (full_name);
create index if not exists appointments_status_starts_at_idx on public.appointments (status, starts_at);
create index if not exists invoices_patient_issued_at_idx on public.invoices (patient_id, issued_at desc);
create index if not exists staff_active_job_title_idx on public.staff (active, job_title);
create index if not exists clinic_settings_updated_at_idx on public.clinic_settings (updated_at desc);

create or replace function public.ayat_set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.ayat_set_updated_at();

drop trigger if exists patients_set_updated_at on public.patients;
create trigger patients_set_updated_at
before update on public.patients
for each row execute function public.ayat_set_updated_at();

drop trigger if exists clinic_settings_set_updated_at on public.clinic_settings;
create trigger clinic_settings_set_updated_at
before update on public.clinic_settings
for each row execute function public.ayat_set_updated_at();

-- Create a profile for new Auth users without granting them a clinic role.
create or replace function public.ayat_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.ayat_handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists ayat_create_profile_after_auth_insert on auth.users;
create trigger ayat_create_profile_after_auth_insert
after insert on auth.users
for each row execute function public.ayat_handle_new_auth_user();

-- Backfill profiles for Auth accounts that existed before this migration.
insert into public.profiles (id, full_name)
select id, nullif(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;

insert into public.clinic_settings (setting_key, setting_value)
values
  ('clinic_name', '"Hayat Dental Clinic"'::jsonb),
  ('currency_code', '"PKR"'::jsonb),
  ('timezone', '"Asia/Karachi"'::jsonb),
  ('contact_phone', '""'::jsonb),
  ('contact_email', '""'::jsonb),
  ('clinic_address', '""'::jsonb),
  ('business_hours', '{}'::jsonb)
on conflict (setting_key) do nothing;
