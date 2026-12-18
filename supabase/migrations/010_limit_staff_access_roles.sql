create or replace function public.request_staff_access(
  p_requested_role text,
  p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_id uuid;
  applicant_email text;
  applicant_name text;
  applicant_phone text;
begin
  if auth.uid() is null then
    raise exception 'Sign in before requesting staff access';
  end if;

  if not public.has_clinic_role(array['patient']) then
    raise exception 'Only patient accounts can request staff access';
  end if;

  if p_requested_role is null or p_requested_role not in (
    'dentist','dental_assistant','inventory_manager'
  ) then
    raise exception 'Choose Dentist, Nurse, or Delivery person';
  end if;

  if p_message is not null and length(trim(p_message)) > 500 then
    raise exception 'Message must be 500 characters or fewer';
  end if;

  select lower(u.email),
         coalesce(nullif(trim(p.full_name), ''), nullif(trim(u.raw_user_meta_data ->> 'full_name'), '')),
         p.phone
  into applicant_email, applicant_name, applicant_phone
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = auth.uid();

  if applicant_email is null then
    raise exception 'Your account email could not be verified';
  end if;

  insert into public.staff_access_requests (
    user_id, email, full_name, phone, requested_role, message
  )
  values (
    auth.uid(), applicant_email, applicant_name, applicant_phone,
    p_requested_role, nullif(trim(p_message), '')
  )
  returning id into request_id;

  return request_id;
exception
  when unique_violation then
    raise exception 'You already have a pending staff-access request';
end;
$$;

create or replace function public.review_staff_access_request(
  p_request_id uuid,
  p_approved boolean,
  p_role text default null,
  p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  access_request public.staff_access_requests%rowtype;
begin
  if auth.uid() is null
     or not public.has_clinic_role(array['super_admin','clinic_admin']) then
    raise exception 'Only clinic administrators can review staff-access requests';
  end if;

  if p_review_note is not null and length(trim(p_review_note)) > 500 then
    raise exception 'Review note must be 500 characters or fewer';
  end if;

  select * into access_request
  from public.staff_access_requests
  where id = p_request_id and status = 'pending'
  for update;

  if not found then
    raise exception 'Pending staff-access request not found';
  end if;

  if p_approved then
    if p_role is null or p_role not in (
      'dentist','dental_assistant','inventory_manager'
    ) then
      raise exception 'Choose Dentist, Nurse, or Delivery person';
    end if;

    insert into public.user_roles (user_id, role)
    values (access_request.user_id, p_role)
    on conflict (user_id) do update set role = excluded.role;

    update public.staff_access_requests
    set status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = nullif(trim(p_review_note), '')
    where id = p_request_id;
  else
    update public.staff_access_requests
    set status = 'rejected',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = nullif(trim(p_review_note), '')
    where id = p_request_id;
  end if;
end;
$$;
