-- Supabase requires PostgreSQL table privileges in addition to RLS policies.
grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.user_roles,
  public.patients,
  public.staff,
  public.treatments,
  public.appointments,
  public.invoices,
  public.invoice_items,
  public.payments,
  public.inventory_products,
  public.stock_movements,
  public.clinic_settings,
  public.audit_logs
to authenticated;
