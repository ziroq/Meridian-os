import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/App.tsx", "utf8");

assert.match(source, /function normalizePageKey\s*\(/, "App must use the shared route normalizer");
assert.match(source, /normalizePageKey\(page\)/, "The active route must use the normalized page key");
assert.match(source, /activePage\s*===\s*"workflows"\s*\?\s*\(/, "The Workflows route must render its dedicated branch");
assert.match(source, /<WorkflowManager\s+organizationId=\{workspace\.id\}\s+role=\{workspace\.role\}\s*\/>/, "The Workflows route must mount the real WorkflowManager");
assert.match(source, /data-testid="meridian-workflow-manager"/, "The real WorkflowManager must expose a browser-test marker");
assert.doesNotMatch(source, /Runtime diagnostic\s*[·:]\s*build 7323f14/, "Remove stale hard-coded diagnostic build text");

const navHandler = source.match(/onClick=\{\(\)\s*=>\s*\{setPage\(item\.label\s*===\s*"Workflows"\s*\?\s*"workflows"\s*:\s*item\.label\)/);
assert.ok(navHandler, "Workflow navigation must use the canonical workflows route");

console.log("Workflow route contract passed.");
