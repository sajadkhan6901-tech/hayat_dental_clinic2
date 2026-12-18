-- Hayat Dental Clinic initial schema. Review and test policies before production.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','clinic_admin','receptionist','dentist','dental_assistant','accountant','inventory_manager','patient')),
  created_at timestamptz not null default now()
);
create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  patient_code text unique not null default ('PAT-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  full_name text not null,
  phone text,
  email text,
  date_of_birth date,
  gender text,
  address text,
  emergency_contact text,
  medical_notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  full_name text not null,
  job_title text not null,
  email text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.treatments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  base_price numeric(12,2) not null default 0 check (base_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id),
  dentist_id uuid references public.staff(id),
  starts_at timestamptz not null,
  duration_minutes integer not null default 30 check (duration_minutes between 5 and 480),
  status text not null default 'scheduled' check (status in ('scheduled','confirmed','checked_in','in_progress','completed','cancelled','no_show')),
  reason text,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists appointments_starts_at_idx on public.appointments(starts_at);
create index if not exists appointments_patient_idx on public.appointments(patient_id);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  patient_id uuid not null references public.patients(id),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0 and paid_amount <= total_amount),
  status text not null default 'unpaid' check (status in ('paid','partially_paid','unpaid','overdue','refunded')),
  due_date date,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0)
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('cash','bank_transfer','card','jazzcash','easypaisa','other')),
  reference text,
  received_by uuid references auth.users(id),
  received_at timestamptz not null default now()
);
create table if not exists public.inventory_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text unique,
  quantity numeric(12,2) not null default 0 check (quantity >= 0),
  minimum_quantity numeric(12,2) not null default 0 check (minimum_quantity >= 0),
  unit text not null default 'unit',
  created_at timestamptz not null default now()
);
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.inventory_products(id),
  quantity_change numeric(12,2) not null,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.clinic_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text unique not null,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Basic helper. Role membership is checked in PostgreSQL, not only in React.
create or replace function public.has_clinic_role(allowed_roles text[])
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = any(allowed_roles)); $$;
revoke all on function public.has_clinic_role(text[]) from public;
grant execute on function public.has_clinic_role(text[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.patients enable row level security;
alter table public.staff enable row level security;
alter table public.treatments enable row level security;
alter table public.appointments enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.inventory_products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.clinic_settings enable row level security;
alter table public.audit_logs enable row level security;

create policy "profile self or admin read" on public.profiles for select to authenticated using (id = auth.uid() or public.has_clinic_role(array['super_admin','clinic_admin']));
create policy "profile self update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "role self read or admin manage" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_clinic_role(array['super_admin','clinic_admin']));
create policy "admin manage roles" on public.user_roles for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin'])) with check (public.has_clinic_role(array['super_admin','clinic_admin']));

create policy "clinic staff read patients" on public.patients for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist','dental_assistant','accountant']));
create policy "authorised staff insert patients" on public.patients for insert to authenticated with check (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist']));
create policy "authorised staff update patients" on public.patients for update to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist'])) with check (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist']));
create policy "admins manage staff" on public.staff for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin'])) with check (public.has_clinic_role(array['super_admin','clinic_admin']));
create policy "staff read staff directory" on public.staff for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist','dental_assistant']));
create policy "authenticated read treatments" on public.treatments for select to authenticated using (true);
create policy "admins manage treatments" on public.treatments for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin'])) with check (public.has_clinic_role(array['super_admin','clinic_admin']));
create policy "clinic staff manage appointments" on public.appointments for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist','dental_assistant'])) with check (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','dentist','dental_assistant']));
create policy "finance and admins read invoices" on public.invoices for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']));
create policy "finance and admins insert invoices" on public.invoices for insert to authenticated with check (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']));
create policy "finance and admins update invoices" on public.invoices for update to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','accountant'])) with check (public.has_clinic_role(array['super_admin','clinic_admin','accountant']));
create policy "invoice items read" on public.invoice_items for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']));
create policy "invoice items manage" on public.invoice_items for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant'])) with check (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']));
create policy "payments read" on public.payments for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']));
create policy "payments create" on public.payments for insert to authenticated with check (public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']));
create policy "inventory read" on public.inventory_products for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','inventory_manager']));
create policy "inventory manage" on public.inventory_products for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','inventory_manager'])) with check (public.has_clinic_role(array['super_admin','clinic_admin','inventory_manager']));
create policy "stock movement read" on public.stock_movements for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin','inventory_manager']));
create policy "stock movement insert" on public.stock_movements for insert to authenticated with check (public.has_clinic_role(array['super_admin','clinic_admin','inventory_manager']));
create policy "settings admin manage" on public.clinic_settings for all to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin'])) with check (public.has_clinic_role(array['super_admin','clinic_admin']));
create policy "audit logs admin read" on public.audit_logs for select to authenticated using (public.has_clinic_role(array['super_admin','clinic_admin']));
create policy "audit logs staff insert" on public.audit_logs for insert to authenticated with check (actor_id = auth.uid());
