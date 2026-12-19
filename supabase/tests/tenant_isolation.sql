-- Tenant isolation smoke test for organizations and customers.
-- Requires two existing auth.users rows. All test data is rolled back.

BEGIN;
CREATE TEMP TABLE tenant_test_ids (
  user_a uuid, user_b uuid, org_a uuid, org_b uuid, customer_b uuid
) ON COMMIT DROP;

DO $setup$
DECLARE u1 uuid; u2 uuid; oa uuid; ob uuid; cb uuid;
BEGIN
  SELECT id INTO u1 FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO u2 FROM auth.users WHERE id <> u1 ORDER BY created_at LIMIT 1;
  IF u1 IS NULL OR u2 IS NULL THEN
    RAISE EXCEPTION 'Two auth.users rows are required';
  END IF;

  INSERT INTO public.organizations(name,slug,created_by)
  VALUES ('Tenant A test','tenant-a-'||substr(gen_random_uuid()::text,1,8),u1)
  RETURNING id INTO oa;
  INSERT INTO public.organizations(name,slug,created_by)
  VALUES ('Tenant B test','tenant-b-'||substr(gen_random_uuid()::text,1,8),u2)
  RETURNING id INTO ob;

  INSERT INTO public.organization_memberships(organization_id,user_id,role)
  VALUES (oa,u1,'owner'),(ob,u2,'owner');

  INSERT INTO public.customers(organization_id,name,created_by)
  VALUES (ob,'Tenant B private customer',u2)
  RETURNING id INTO cb;

  INSERT INTO pg_temp.tenant_test_ids VALUES (u1,u2,oa,ob,cb);
END;
$setup$;

GRANT SELECT ON pg_temp.tenant_test_ids TO authenticated;
SET LOCAL ROLE authenticated;

DO $verify$
DECLARE t record; affected integer; visible_count integer;
BEGIN
  SELECT * INTO t FROM pg_temp.tenant_test_ids;
  PERFORM set_config('request.jwt.claim.sub',t.user_a::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);

  UPDATE public.organizations SET name='Tenant A updated' WHERE id=t.org_a;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN
    RAISE EXCEPTION 'Owner could not update own organization; rows=%',affected;
  END IF;

  UPDATE public.organizations SET name='Unauthorized Tenant B edit' WHERE id=t.org_b;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'User A updated another organisation';
  END IF;

  SELECT count(*) INTO visible_count FROM public.customers WHERE id=t.customer_b;
  IF visible_count <> 0 THEN
    RAISE EXCEPTION 'User A can read another organisation customer';
  END IF;

  UPDATE public.customers SET name='Unauthorized edit' WHERE id=t.customer_b;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'User A updated another organisation customer';
  END IF;

  DELETE FROM public.customers WHERE id=t.customer_b;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'User A deleted another organisation customer';
  END IF;

  BEGIN
    INSERT INTO public.customers(organization_id,name,created_by)
    VALUES (t.org_b,'Unauthorized insert',t.user_a);
    RAISE EXCEPTION 'User A inserted into another organisation';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$verify$;

RESET ROLE;
ROLLBACK;
