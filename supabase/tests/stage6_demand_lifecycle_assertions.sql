-- Stage 6 lifecycle and contact-history security assertions.
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);

-- A member can qualify and assign a lead to another member in the same workspace.
update public.leads
set status = 'contacted',
    owner_user_id = '20000000-0000-0000-0000-000000000001',
    next_follow_up_at = now() + interval '1 day'
where organization_id = '10000000-0000-0000-0000-000000000001'
  and full_name = 'Owner-created lead';
do $member_update$
begin
  if not exists (
    select 1 from public.leads
    where full_name = 'Owner-created lead'
      and status = 'contacted'
      and owner_user_id = '20000000-0000-0000-0000-000000000001'
      and next_follow_up_at is not null
  ) then raise exception 'FAIL: member could not update lead lifecycle, assignment and follow-up'; end if;
end;
$member_update$;

-- Assignment to a user outside the tenant must be rejected.
do $foreign_assignment$
begin
  begin
    update public.leads set owner_user_id = '20000000-0000-0000-0000-000000000004'
    where full_name = 'Owner-created lead';
    raise exception 'FAIL: cross-tenant lead assignment unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$foreign_assignment$;

-- Creator and organisation identity are immutable even for an editor.
do $immutable_identity$
begin
  begin
    update public.leads set created_by = '20000000-0000-0000-0000-000000000002'
    where full_name = 'Owner-created lead';
    raise exception 'FAIL: lead creator identity unexpectedly changed';
  exception when raise_exception then
    if sqlerrm = 'FAIL: lead creator identity unexpectedly changed' then raise; end if;
  end;
end;
$immutable_identity$;

-- Members can append interaction history; it records the authenticated actor.
insert into public.communications(organization_id,lead_id,channel,direction,subject,body,created_by)
select organization_id,id,'email','outbound','Introductory email','Recorded for QA only','20000000-0000-0000-0000-000000000002'
from public.leads where full_name = 'Owner-created lead';

do $history_actor$
begin
  if not exists (
    select 1 from public.communications
    where subject = 'Introductory email'
      and created_by = '20000000-0000-0000-0000-000000000002'
  ) then raise exception 'FAIL: interaction history was not recorded'; end if;
end;
$history_actor$;

-- Viewer can read but cannot append or mutate interaction history or leads.
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
do $viewer_access$
begin
  if (select count(*) from public.communications) <> 1 then
    raise exception 'FAIL: viewer cannot read workspace interaction history';
  end if;
  begin
    insert into public.communications(organization_id,channel,direction,created_by)
    values ('10000000-0000-0000-0000-000000000001','phone','inbound','20000000-0000-0000-0000-000000000003');
    raise exception 'FAIL: viewer interaction insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  update public.leads set status = 'qualified' where full_name = 'Owner-created lead';
  if found then raise exception 'FAIL: viewer lead update unexpectedly succeeded'; end if;
  update public.communications set body = 'tampered' where subject = 'Introductory email';
  if found then raise exception 'FAIL: interaction history update unexpectedly succeeded'; end if;
  delete from public.communications where subject = 'Introductory email';
  if found then raise exception 'FAIL: interaction history delete unexpectedly succeeded'; end if;
end;
$viewer_access$;

-- Another tenant cannot see interaction history.
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',false);
do $tenant_isolation$
begin
  if (select count(*) from public.communications) <> 0 then
    raise exception 'FAIL: cross-tenant interaction history read was not isolated';
  end if;
end;
$tenant_isolation$;
reset role;

-- The editor helper must be outside the exposed public schema.
do $private_helper$
begin
  if to_regprocedure('private.is_org_editor(uuid)') is null then
    raise exception 'FAIL: private editor helper was not created';
  end if;
  if to_regprocedure('public.is_org_editor(uuid)') is not null then
    raise exception 'FAIL: exposed public editor helper still exists';
  end if;
  if not has_schema_privilege('authenticated','private','USAGE') then
    raise exception 'FAIL: authenticated role cannot resolve the RLS helper';
  end if;
  if not has_function_privilege('authenticated','private.is_org_editor(uuid)','EXECUTE') then
    raise exception 'FAIL: authenticated role cannot execute the RLS helper';
  end if;
end;
$private_helper$;

do $final$
begin
  raise notice 'STAGE_6_DEMAND_LIFECYCLE_AND_HISTORY_TESTS_PASSED';
end;
$final$;
