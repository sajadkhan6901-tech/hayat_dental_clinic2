create or replace function public.collect_invoice_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_method text,
  p_reference text default null
)
returns table (new_paid_amount numeric, remaining_amount numeric, new_status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  invoice_row public.invoices%rowtype;
  payment_amount numeric(12,2);
  balance numeric(12,2);
  updated_paid numeric(12,2);
  updated_status text;
begin
  if auth.uid() is null then
    raise exception 'Sign in before collecting a payment';
  end if;

  if not public.has_clinic_role(array['super_admin','clinic_admin','receptionist','accountant']) then
    raise exception 'Your account cannot collect invoice payments';
  end if;

  if p_amount is null then
    raise exception 'Enter a payment amount';
  end if;
  payment_amount := round(p_amount, 2);
  if payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_method is null or p_method not in ('cash','bank_transfer','card','jazzcash','easypaisa','other') then
    raise exception 'Choose a valid payment method';
  end if;

  if p_reference is not null and length(trim(p_reference)) > 200 then
    raise exception 'Payment reference must be 200 characters or fewer';
  end if;

  select * into invoice_row
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found';
  end if;
  if invoice_row.status = 'refunded' then
    raise exception 'A refunded invoice cannot receive a payment';
  end if;

  balance := greatest(invoice_row.total_amount - invoice_row.paid_amount, 0);
  if balance <= 0 then
    raise exception 'This invoice is already paid in full';
  end if;
  if payment_amount > balance then
    raise exception 'Payment amount cannot exceed the remaining balance';
  end if;

  updated_paid := invoice_row.paid_amount + payment_amount;
  updated_status := case
    when updated_paid >= invoice_row.total_amount then 'paid'
    else 'partially_paid'
  end;

  insert into public.payments (invoice_id, amount, method, reference, received_by)
  values (p_invoice_id, payment_amount, p_method, nullif(trim(p_reference), ''), auth.uid());

  update public.invoices
  set paid_amount = updated_paid,
      status = updated_status
  where id = p_invoice_id;

  return query
  select updated_paid, greatest(invoice_row.total_amount - updated_paid, 0), updated_status;
end;
$$;

revoke all on function public.collect_invoice_payment(uuid, numeric, text, text) from public, anon;
grant execute on function public.collect_invoice_payment(uuid, numeric, text, text) to authenticated;
