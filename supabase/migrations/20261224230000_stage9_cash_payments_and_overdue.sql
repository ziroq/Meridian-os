-- Applied to live project csprkdsiqbgvcuuiezsb (stage9_cash_payments_and_overdue).
-- Payments are recorded against one invoice. The balance cannot be overpaid, and
-- invoices move to partially paid or paid automatically. Overdue is set by the database.

create or replace function public.record_invoice_payment(
  p_invoice_id uuid, p_amount numeric, p_payment_date date, p_payment_method text, p_reference text
) returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invoices%rowtype;
  v_balance numeric;
  v_payment_id uuid;
  v_new_paid numeric;
  v_new_status text;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found' using errcode = 'P0002'; end if;
  if not private.is_org_editor(v_inv.organization_id) then
    raise exception 'Only members and above can record payments' using errcode = '42501';
  end if;
  if v_inv.status not in ('issued','partially_paid','overdue') then
    raise exception 'Payments can only be recorded against issued, partially paid or overdue invoices' using errcode = '23514';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero' using errcode = '22023';
  end if;
  v_balance := v_inv.total_amount - v_inv.amount_paid;
  if p_amount > v_balance then
    raise exception 'Payment of % exceeds the balance of % on this invoice', p_amount, v_balance using errcode = '23514';
  end if;
  if p_payment_method is not null and char_length(p_payment_method) > 60 then
    raise exception 'Payment method must be 60 characters or fewer' using errcode = '22023';
  end if;
  if p_reference is not null and char_length(p_reference) > 120 then
    raise exception 'Reference must be 120 characters or fewer' using errcode = '22023';
  end if;

  insert into public.payments (organization_id, customer_id, amount, currency, status, payment_date, payment_method, provider_reference, created_by)
  values (v_inv.organization_id, v_inv.customer_id, p_amount, v_inv.currency, 'recorded',
          coalesce(p_payment_date, current_date), nullif(btrim(coalesce(p_payment_method,'')),''),
          nullif(btrim(coalesce(p_reference,'')),''), v_uid)
  returning id into v_payment_id;

  insert into public.payment_allocations (organization_id, payment_id, invoice_id, amount)
  values (v_inv.organization_id, v_payment_id, v_inv.id, p_amount);

  v_new_paid := v_inv.amount_paid + p_amount;
  v_new_status := case when v_new_paid >= v_inv.total_amount then 'paid' else 'partially_paid' end;
  update public.invoices set amount_paid = v_new_paid, status = v_new_status, updated_at = now() where id = v_inv.id;

  return jsonb_build_object('payment_id', v_payment_id, 'invoice_id', v_inv.id,
    'amount_paid', v_new_paid, 'balance', v_inv.total_amount - v_new_paid, 'status', v_new_status);
end;
$$;

create or replace function public.mark_overdue_invoices(p_organization_id uuid)
returns integer
language plpgsql security definer set search_path to ''
as $$
declare
  v_count integer;
begin
  if not public.is_org_member(p_organization_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  update public.invoices
     set status = 'overdue', updated_at = now()
   where organization_id = p_organization_id
     and status in ('issued','partially_paid')
     and due_date is not null
     and due_date < current_date
     and total_amount > amount_paid;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.customer_payment_history(p_organization_id uuid, p_customer_id uuid)
returns table (payment_date date, amount numeric, currency char(3), method text, reference text, invoice_number text)
language sql stable security invoker set search_path to ''
as $$
  select p.payment_date, p.amount, p.currency, p.payment_method, p.provider_reference, i.invoice_number
    from public.payments p
    join public.payment_allocations a on a.payment_id = p.id
    join public.invoices i on i.id = a.invoice_id
   where p.organization_id = p_organization_id
     and p.customer_id = p_customer_id
     and p.status = 'recorded'
   order by p.payment_date desc, p.created_at desc;
$$;

revoke all on function public.record_invoice_payment(uuid, numeric, date, text, text) from public, anon;
grant execute on function public.record_invoice_payment(uuid, numeric, date, text, text) to authenticated;
revoke all on function public.mark_overdue_invoices(uuid) from public, anon;
grant execute on function public.mark_overdue_invoices(uuid) to authenticated;
revoke all on function public.customer_payment_history(uuid, uuid) from public, anon;
grant execute on function public.customer_payment_history(uuid, uuid) to authenticated;
