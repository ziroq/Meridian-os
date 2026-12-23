-- Applied to live project csprkdsiqbgvcuuiezsb (stage5_domain_event_triggers).
-- Publishes business events for the new workflow triggers. The dispatcher routes
-- any event type to matching enabled workflows. Idempotency keys prevent duplicates.

create or replace function private.publish_domain_event(
  p_org uuid, p_event_type text, p_entity_type text, p_entity_id uuid,
  p_payload jsonb, p_key text, p_occurred_at timestamptz
) returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.business_events (
    organization_id, event_type, schema_version, entity_type, entity_id,
    actor_user_id, occurred_at, payload, idempotency_key
  ) values (
    p_org, p_event_type, 1, p_entity_type, p_entity_id,
    (select auth.uid()), coalesce(p_occurred_at, pg_catalog.now()), p_payload, p_key
  )
  on conflict (organization_id, idempotency_key) do nothing;
end;
$$;
revoke all on function private.publish_domain_event(uuid, text, text, uuid, jsonb, text, timestamptz) from public, anon, authenticated;

create or replace function private.on_customer_created() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  perform private.publish_domain_event(new.organization_id, 'customer.created', 'customer', new.id,
    jsonb_build_object('customer_id', new.id, 'name', new.name, 'email', new.email, 'lifecycle_status', new.lifecycle_status),
    'customer.created:' || new.id::text, new.created_at);
  return new;
end;
$$;
create trigger domain_events_customer_created after insert on public.customers
  for each row execute function private.on_customer_created();

create or replace function private.on_lead_status_changed() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  if new.status is distinct from old.status then
    perform private.publish_domain_event(new.organization_id, 'lead.status_changed', 'lead', new.id,
      jsonb_build_object('lead_id', new.id, 'full_name', new.full_name, 'from_status', old.status, 'to_status', new.status, 'owner_user_id', new.owner_user_id),
      'lead.status_changed:' || new.id::text || ':' || new.updated_at::text, new.updated_at);
    if new.status = 'qualified' then
      perform private.publish_domain_event(new.organization_id, 'lead.qualified', 'lead', new.id,
        jsonb_build_object('lead_id', new.id, 'full_name', new.full_name, 'owner_user_id', new.owner_user_id, 'customer_id', new.customer_id),
        'lead.qualified:' || new.id::text || ':' || new.updated_at::text, new.updated_at);
    end if;
  end if;
  return new;
end;
$$;
create trigger domain_events_lead_status after update of status on public.leads
  for each row execute function private.on_lead_status_changed();

create or replace function private.on_invoice_status_changed() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare
  v_event text;
begin
  if tg_op = 'INSERT' then
    if new.status = 'issued' then v_event := 'invoice.issued'; end if;
  elsif new.status is distinct from old.status then
    v_event := case new.status
      when 'issued' then 'invoice.issued'
      when 'paid' then 'invoice.paid'
      when 'overdue' then 'invoice.overdue'
      else null
    end;
  end if;
  if v_event is not null then
    perform private.publish_domain_event(new.organization_id, v_event, 'invoice', new.id,
      jsonb_build_object('invoice_id', new.id, 'invoice_number', new.invoice_number, 'customer_id', new.customer_id,
        'currency', new.currency, 'total_amount', new.total_amount, 'amount_paid', new.amount_paid,
        'due_date', new.due_date, 'status', new.status),
      v_event || ':' || new.id::text || ':' || coalesce(new.updated_at, new.created_at)::text,
      coalesce(new.updated_at, new.created_at));
  end if;
  return new;
end;
$$;
create trigger domain_events_invoice_status after insert or update of status on public.invoices
  for each row execute function private.on_invoice_status_changed();

create or replace function private.on_payment_recorded() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  if new.status = 'recorded' then
    perform private.publish_domain_event(new.organization_id, 'payment.recorded', 'payment', new.id,
      jsonb_build_object('payment_id', new.id, 'customer_id', new.customer_id, 'amount', new.amount,
        'currency', new.currency, 'payment_date', new.payment_date, 'payment_method', new.payment_method),
      'payment.recorded:' || new.id::text, new.created_at);
  end if;
  return new;
end;
$$;
create trigger domain_events_payment_recorded after insert on public.payments
  for each row execute function private.on_payment_recorded();

create or replace function private.on_task_completed() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  if new.status = 'completed' and new.status is distinct from old.status then
    perform private.publish_domain_event(new.organization_id, 'task.completed', 'task', new.id,
      jsonb_build_object('task_id', new.id, 'title', new.title, 'customer_id', new.customer_id,
        'assignee_user_id', new.assignee_user_id, 'completed_at', new.completed_at),
      'task.completed:' || new.id::text || ':' || coalesce(new.completed_at, new.updated_at)::text,
      coalesce(new.completed_at, new.updated_at));
  end if;
  return new;
end;
$$;
create trigger domain_events_task_completed after update of status on public.tasks
  for each row execute function private.on_task_completed();

create or replace function private.on_approval_decided() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected', 'expired') then
    perform private.publish_domain_event(new.organization_id, 'approval.decided', 'approval', new.id,
      jsonb_build_object('approval_id', new.id, 'decision', new.status, 'action_type', new.action_type,
        'workflow_run_id', new.workflow_run_id, 'decided_at', new.decided_at),
      'approval.decided:' || new.id::text,
      coalesce(new.decided_at, now()));
  end if;
  return new;
end;
$$;
create trigger domain_events_approval_decided after update of status on public.approvals
  for each row execute function private.on_approval_decided();
