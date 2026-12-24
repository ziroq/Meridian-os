-- Recovered from supabase_migrations.schema_migrations (applied SQL).
-- Include the lead's existing customer link in the trusted lead.created payload.
create or replace function public.publish_lead_created_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.business_events (
    organization_id,event_type,schema_version,entity_type,entity_id,
    actor_user_id,occurred_at,payload,idempotency_key
  ) values (
    new.organization_id,'lead.created',1,'lead',new.id,auth.uid(),
    coalesce(new.created_at,pg_catalog.now()),
    pg_catalog.jsonb_build_object(
      'lead_id',new.id,
      'customer_id',new.customer_id,
      'full_name',new.full_name,
      'email',new.email,
      'source',new.source,
      'status',new.status,
      'owner_user_id',new.owner_user_id,
      'created_at',new.created_at
    ),
    'lead.created:'||new.id::text
  ) on conflict (organization_id,idempotency_key) do nothing;
  return new;
end;
$function$;
revoke all on function public.publish_lead_created_event() from public,anon,authenticated;
