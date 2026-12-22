-- Applied to live project csprkdsiqbgvcuuiezsb.
-- Restores table write privileges for signed-in users on workflow_definitions.
-- Row-level security still limits writes to owners and admins.
grant insert, update, delete on table public.workflow_definitions to authenticated;
