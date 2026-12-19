create or replace function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_org uuid;
  v_actor uuid;
  v_entity uuid;
  v_before jsonb;
  v_after jsonb;
  v_record jsonb;
begin
  if tg_op = 'DELETE' then
    v_record := to_jsonb(old);
    v_before := v_record;
  elsif tg_op = 'UPDATE' then
    v_record := to_jsonb(new);
    v_before := to_jsonb(old);
    v_after := v_record;
  else
    v_record := to_jsonb(new);
    v_after := v_record;
  end if;

  v_org := nullif(v_record ->> 'organization_id', '')::uuid;

  if v_org is null and tg_table_name = 'organizations' then
    v_org := nullif(v_record ->> 'id', '')::uuid;
  end if;

  v_entity := nullif(v_record ->> 'id', '')::uuid;
  v_actor := auth.uid();

  if v_org is null then
    raise exception 'Audit log cannot resolve organization scope for table %', tg_table_name;
  end if;

  insert into public.audit_logs(
    organization_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    before_state,
    after_state
  )
  values (
    v_org,
    v_actor,
    lower(tg_op),
    tg_table_name,
    v_entity,
    v_before,
    v_after
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;
