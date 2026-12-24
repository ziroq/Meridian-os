-- Recovered from supabase_migrations.schema_migrations (applied SQL).
DROP POLICY IF EXISTS "owners and admins update organizations" ON public.organizations;

CREATE POLICY "owners and admins update organizations"
ON public.organizations
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.organization_memberships AS membership
    WHERE membership.organization_id = organizations.id
      AND membership.user_id = (SELECT auth.uid())
      AND membership.role IN ('owner', 'admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.organization_memberships AS membership
    WHERE membership.organization_id = organizations.id
      AND membership.user_id = (SELECT auth.uid())
      AND membership.role IN ('owner', 'admin')
  )
);
