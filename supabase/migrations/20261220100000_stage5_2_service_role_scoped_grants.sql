-- Restore only the service-role table privileges required by the Stage 5.2
-- workflow-definitions Edge Function and its guarded production acceptance runner.
-- Tenant authorization remains enforced by explicit organization membership checks
-- in the Edge Function; service_role is never exposed to browser clients.

GRANT SELECT ON TABLE public.organizations TO service_role;

GRANT SELECT, INSERT, DELETE
ON TABLE public.organization_memberships
TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.workflow_definitions
TO service_role;
