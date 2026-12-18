create or replace function public.claim_initial_super_admin(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(714203, 1);

  if exists (
    select 1
    from public.user_roles
    where role in ('super_admin', 'clinic_admin')
  ) then
    return exists (
      select 1 from public.user_roles
      where user_id = p_user_id and role = 'super_admin'
    );
  end if;

  update public.user_roles
  set role = 'super_admin'
  where user_id = p_user_id and role = 'patient';

  return found;
end;
$$;

revoke all on function public.claim_initial_super_admin(uuid) from public, anon, authenticated;
grant execute on function public.claim_initial_super_admin(uuid) to service_role;
