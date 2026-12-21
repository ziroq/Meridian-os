insert into public.organizations(id) values
('10000000-0000-0000-0000-000000000001'),
('10000000-0000-0000-0000-000000000002');

insert into public.organization_memberships(organization_id,user_id,role) values
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','owner'),
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','member'),
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','viewer'),
('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000004','member');

set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
insert into public.leads(organization_id,full_name,email,source,owner_user_id,created_by)
values ('10000000-0000-0000-0000-000000000001','Owner-created lead','owner@example.com','website',
'20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
insert into public.leads(organization_id,capture_request_id,full_name,source,owner_user_id,created_by)
values ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Member-created lead','referral',
'20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002');
insert into public.leads(organization_id,capture_request_id,full_name,source,owner_user_id,created_by)
values ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Duplicate retry must be ignored','referral',
'20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002')
on conflict (organization_id,capture_request_id) do nothing;
do $dedupe$
begin
  if (select count(*) from public.leads where capture_request_id='30000000-0000-0000-0000-000000000001') <> 1 then
    raise exception 'FAIL: duplicate capture request created more than one lead';
  end if;
end;
$dedupe$;

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
do $viewer$
begin
  begin
    insert into public.leads(organization_id,full_name,owner_user_id,created_by)
    values ('10000000-0000-0000-0000-000000000001','Viewer must not create',
    '20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000003');
    raise exception 'FAIL: viewer insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
  update public.leads set notes = 'viewer must not update' where full_name = 'Owner-created lead';
  if found then
    raise exception 'FAIL: viewer update unexpectedly succeeded';
  end if;
  delete from public.leads where full_name = 'Owner-created lead';
  if found then
    raise exception 'FAIL: viewer delete unexpectedly succeeded';
  end if;
  if (select count(*) from public.leads) <> 2 then
    raise exception 'FAIL: viewer changed lead rows';
  end if;
end;
$viewer$;

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
do $spoof$
begin
  begin
    insert into public.leads(organization_id,full_name,owner_user_id,created_by)
    values ('10000000-0000-0000-0000-000000000001','Spoofed creator',
    '20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002');
    raise exception 'FAIL: spoofed creator unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end;
$spoof$;

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',false);
do $tenant$
begin
  if (select count(*) from public.leads) <> 0 then
    raise exception 'FAIL: cross-tenant lead read was not isolated';
  end if;
  begin
    insert into public.leads(organization_id,full_name,owner_user_id,created_by)
    values ('10000000-0000-0000-0000-000000000001','Cross-tenant write',
    '20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000004');
    raise exception 'FAIL: cross-tenant insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end;
$tenant$;
reset role;

-- Validate database-side input constraints independently of the browser.
do $invalid$
begin
  begin
    insert into public.leads(organization_id,full_name) values
    ('10000000-0000-0000-0000-000000000001',' ');
    raise exception 'FAIL: blank lead name unexpectedly succeeded';
  exception when check_violation then null;
  end;
  begin
    insert into public.leads(organization_id,full_name,email) values
    ('10000000-0000-0000-0000-000000000001','Valid name','not-an-email');
    raise exception 'FAIL: invalid email unexpectedly succeeded';
  exception when check_violation then null;
  end;
  begin
    insert into public.leads(organization_id,full_name,phone) values
    ('10000000-0000-0000-0000-000000000001','Valid name',repeat('1',41));
    raise exception 'FAIL: oversized phone unexpectedly succeeded';
  exception when check_violation then null;
  end;
  begin
    insert into public.leads(organization_id,full_name,source) values
    ('10000000-0000-0000-0000-000000000001','Valid name',repeat('s',81));
    raise exception 'FAIL: oversized source unexpectedly succeeded';
  exception when check_violation then null;
  end;
  begin
    insert into public.leads(organization_id,full_name,notes) values
    ('10000000-0000-0000-0000-000000000001','Valid name',repeat('n',4001));
    raise exception 'FAIL: oversized notes unexpectedly succeeded';
  exception when check_violation then null;
  end;
end;
$invalid$;

do $final$
begin
  if (select count(*) from public.leads) <> 2 then
    raise exception 'FAIL: expected exactly two valid leads';
  end if;
  raise notice 'STAGE_6_1_LEAD_SECURITY_TESTS_PASSED';
end;
$final$;
