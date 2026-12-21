import { assertEquals } from "jsr:@std/assert@1";
import { createWorkflowDefinitionsHandler } from "../functions/workflow-definitions/index.ts";

const organizationId = "11111111-1111-4111-8111-111111111111";
const workflowId = "22222222-2222-4222-8222-222222222222";
const definition = {
  trigger: { event_type: "lead.created" },
  steps: [{ id: "step1", type: "event.emit", event_type: "lead.processed", payload: {} }],
};

function makeHarness(role: string | null, storedVersion = 1) {
  const state = { role, storedVersion, writes: 0, lastWorkflowFilters: {} as Record<string, unknown> };
  const workflow = {
    id: workflowId,
    organization_id: organizationId,
    name: "Lead follow-up",
    description: null,
    trigger_type: "event",
    definition,
    is_enabled: false,
    version: storedVersion,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };

  class Query {
    table: string;
    operation = "select";
    values: Record<string, unknown> = {};
    filters: Record<string, unknown> = {};
    constructor(table: string) { this.table = table; }
    select(_columns: string) { return this; }
    eq(column: string, value: unknown) { this.filters[column] = value; return this; }
    order(_column: string, _options: unknown) { return this; }
    limit(_count: number) { return this; }
    insert(values: Record<string, unknown>) { this.operation = "insert"; this.values = values; return this; }
    update(values: Record<string, unknown>) { this.operation = "update"; this.values = values; return this; }
    async maybeSingle() { return this.execute(true); }
    async single() { return this.execute(true); }
    then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
      return this.execute(false).then(resolve, reject);
    }
    async execute(single: boolean) {
      if (this.table === "organization_memberships") {
        return { data: state.role ? { role: state.role } : null, error: null };
      }
      if (this.table !== "workflow_definitions") return { data: null, error: null };
      state.lastWorkflowFilters = { ...this.filters };
      if (this.filters.organization_id !== undefined && this.filters.organization_id !== organizationId) return { data: null, error: null };
      if (this.filters.id !== undefined && this.filters.id !== workflowId) return { data: null, error: null };
      if (this.operation === "insert") {
        state.writes += 1;
        return { data: { ...workflow, ...this.values, version: 1 }, error: null };
      }
      if (this.operation === "update") {
        if (this.filters.version !== state.storedVersion) return { data: null, error: null };
        state.writes += 1;
        state.storedVersion = Number(this.values.version);
        return { data: { ...workflow, ...this.values, version: state.storedVersion }, error: null };
      }
      if (this.filters.version !== undefined && this.filters.version !== state.storedVersion) {
        return { data: null, error: null };
      }
      if (single) return { data: workflow, error: null };
      return { data: [], error: null };
    }
  }

  const createClient = (_url: string, key: string) => {
    if (key === "anon-key") {
      return { auth: { getUser: async () => ({ data: { user: { id: "33333333-3333-4333-8333-333333333333" } }, error: null }) } };
    }
    return { from: (table: string) => new Query(table) };
  };
  const handler = createWorkflowDefinitionsHandler({
    createClient: createClient as never,
    env: { get: (name: string) => ({
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "service-key",
    }[name]) },
  });
  return { handler, state };
}

function request(method: string, body?: unknown) {
  return new Request(`https://meridian.test/workflow-definitions?organization_id=${organizationId}`, {
    method,
    headers: { authorization: "Bearer test-token", "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

Deno.test("owner can create a valid workflow", async () => {
  const { handler, state } = makeHarness("owner");
  const response = await handler(request("POST", { name: "Lead follow-up", trigger_type: "event", definition }));
  assertEquals(response.status, 201);
  assertEquals(state.writes, 1);
});

Deno.test("admin can create a valid workflow", async () => {
  const { handler } = makeHarness("admin");
  const response = await handler(request("POST", { name: "Lead follow-up", trigger_type: "event", definition }));
  assertEquals(response.status, 201);
});

Deno.test("member cannot create a workflow", async () => {
  const { handler, state } = makeHarness("member");
  const response = await handler(request("POST", { name: "Lead follow-up", trigger_type: "event", definition }));
  assertEquals(response.status, 403);
  assertEquals(state.writes, 0);
});

Deno.test("viewer cannot update a workflow", async () => {
  const { handler, state } = makeHarness("viewer");
  const response = await handler(request("PATCH", { id: workflowId, expected_version: 1, name: "Changed" }));
  assertEquals(response.status, 403);
  assertEquals(state.writes, 0);
});

Deno.test("non-member cannot access another organisation", async () => {
  const { handler } = makeHarness(null);
  const response = await handler(request("GET"));
  assertEquals(response.status, 403);
});

Deno.test("duplicate step IDs are rejected before database writes", async () => {
  const { handler, state } = makeHarness("owner");
  const invalid = { trigger: { event_type: "lead.created" }, steps: [
    { id: "duplicate", type: "event.emit", event_type: "lead.processed" },
    { id: "duplicate", type: "event.emit", event_type: "lead.processed" },
  ] };
  const response = await handler(request("POST", { name: "Invalid", trigger_type: "event", definition: invalid }));
  assertEquals(response.status, 400);
  assertEquals(state.writes, 0);
});

Deno.test("stale workflow version returns conflict", async () => {
  const { handler, state } = makeHarness("owner", 2);
  const response = await handler(request("PATCH", { id: workflowId, expected_version: 1, name: "Changed" }));
  assertEquals(response.status, 409);
  assertEquals(state.writes, 0);
});


Deno.test("owner can update a workflow and version increments", async () => {
  const { handler, state } = makeHarness("owner", 3);
  const response = await handler(request("PATCH", {
    id: workflowId,
    expected_version: 3,
    name: "Updated follow-up",
  }));
  const body = await response.json();
  assertEquals(response.status, 200);
  assertEquals(body.workflow.version, 4);
  assertEquals(body.workflow.name, "Updated follow-up");
  assertEquals(state.storedVersion, 4);
  assertEquals(state.writes, 1);
});

Deno.test("event trigger rejects a missing event type", async () => {
  const { handler, state } = makeHarness("owner");
  const invalid = { trigger: {}, steps: [] };
  const response = await handler(request("POST", {
    name: "Invalid trigger",
    trigger_type: "event",
    definition: invalid,
  }));
  assertEquals(response.status, 400);
  assertEquals(state.writes, 0);
});

Deno.test("malformed event type is rejected before database writes", async () => {
  const { handler, state } = makeHarness("owner");
  const invalid = {
    trigger: { event_type: "Lead Created!" },
    steps: [],
  };
  const response = await handler(request("POST", {
    name: "Invalid event",
    trigger_type: "event",
    definition: invalid,
  }));
  assertEquals(response.status, 400);
  assertEquals(state.writes, 0);
});

Deno.test("workflow listing is constrained to the requested organization", async () => {
  const { handler, state } = makeHarness("member");
  const response = await handler(request("GET"));
  assertEquals(response.status, 200);
  assertEquals(state.lastWorkflowFilters.organization_id, organizationId);
});

Deno.test("unauthenticated request is rejected", async () => {
  const { handler } = makeHarness("owner");
  const response = await handler(new Request(`https://meridian.test/workflow-definitions?organization_id=${organizationId}`, { method: "GET" }));
  assertEquals(response.status, 401);
});
