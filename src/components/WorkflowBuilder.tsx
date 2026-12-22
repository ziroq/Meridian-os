import { useState } from "react";
import {
  Background, Controls, Handle, Position, ReactFlow, addEdge,
  useEdgesState, useNodesState,
  type Connection, type Edge, type Node, type NodeProps
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowLeft, Globe, ListChecks, LoaderCircle, ShieldQuestion, Trash2, Zap } from "lucide-react";

export type Step = {
  id: string;
  type: string;
  reason?: string;
  action_type?: string;
  expires_in_seconds?: number;
  payload: Record<string, unknown>;
};

export type Definition = {
  trigger: { event_type: string };
  steps: Step[];
  lineage?: string;
};

// Every trigger here is published by the database when that business event happens.
export const TRIGGERS: Array<{ id: string; label: string; area: string }> = [
  { id: "lead.created", label: "A new lead is captured", area: "Demand" },
  { id: "lead.qualified", label: "A lead is qualified", area: "Demand" },
  { id: "lead.status_changed", label: "A lead changes status", area: "Demand" },
  { id: "customer.created", label: "A new customer is added", area: "Revenue" },
  { id: "invoice.issued", label: "An invoice is issued", area: "Cash" },
  { id: "invoice.paid", label: "An invoice is paid", area: "Cash" },
  { id: "invoice.overdue", label: "An invoice becomes overdue", area: "Cash" },
  { id: "payment.recorded", label: "A payment is recorded", area: "Cash" },
  { id: "task.completed", label: "A task is completed", area: "Delivery" },
  { id: "approval.decided", label: "An approval is decided", area: "Control" }
];

export function triggerLabel(id: string): string {
  return TRIGGERS.find(item => item.id === id)?.label ?? id;
}

export const MAX_STEPS = 5;
const TRIGGER_ID = "trigger";
const SPACING = 280;
const priorities = ["low", "normal", "high", "urgent"];

type NodeData = { kind: "trigger" | "step"; step?: Step; trigger?: string };
type FlowNode = Node<NodeData>;

type Props = {
  initialName: string;
  initialDescription: string;
  initialTrigger: string;
  initialSteps: Step[];
  saving: boolean;
  onCancel: () => void;
  onSave: (input: { name: string; description: string | null; trigger: string; steps: Step[] }) => void;
};

function newId(prefix: string) {
  return prefix + "-" + crypto.randomUUID().slice(0, 8);
}
function taskStep(): Step {
  return {
    id: newId("task"),
    type: "task.create",
    payload: { title: "Follow up with new lead", description: null, priority: "normal", assign_to_lead_owner: true, use_event_customer: false }
  };
}
function approvalStep(): Step {
  return {
    id: newId("approval"),
    type: "approval.request",
    reason: "Confirm this lead should receive follow-up.",
    action_type: "workflow.lead_follow_up",
    expires_in_seconds: 86400,
    payload: {}
  };
}
function webhookStep(): Step {
  return { id: newId("webhook"), type: "webhook.call", payload: { url: "https://", label: "Notify my system" } };
}
function edge(source: string, target: string): Edge {
  return { id: "e-" + source + "-" + target, source, target };
}
function hostOf(url: unknown): string {
  try {
    return new URL(String(url)).hostname || "Webhook";
  } catch {
    return "Webhook";
  }
}

// Walks the connections from the trigger. Returns step ids in order, or a reason the chain is broken.
function walk(edges: Edge[]): { order: string[] } | { error: string } {
  const next = new Map<string, string[]>();
  for (const item of edges) {
    next.set(item.source, [...(next.get(item.source) ?? []), item.target]);
  }
  for (const targets of next.values()) {
    if (targets.length > 1) return { error: "Each step can connect to only one next step." };
  }
  const order: string[] = [];
  const visited = new Set<string>();
  let current: string | undefined = TRIGGER_ID;
  while (current) {
    const following: string | undefined = next.get(current)?.[0];
    if (!following) break;
    if (visited.has(following)) return { error: "The workflow loops back on itself. Remove the loop." };
    visited.add(following);
    order.push(following);
    current = following;
  }
  return { order };
}

function layoutChain(nodes: FlowNode[], edges: Edge[]): FlowNode[] {
  const result = walk(edges);
  if ("error" in result) return nodes;
  const positions = new Map<string, { x: number; y: number }>();
  result.order.forEach((id, index) => positions.set(id, { x: (index + 1) * SPACING, y: 120 }));
  return nodes.map(node => {
    if (node.id === TRIGGER_ID) return { ...node, position: { x: 0, y: 120 } };
    const position = positions.get(node.id);
    return position ? { ...node, position } : node;
  });
}

function buildGraph(trigger: string, steps: Step[]): { nodes: FlowNode[]; edges: Edge[] } {
  const nodes: FlowNode[] = [
    { id: TRIGGER_ID, type: "trigger", position: { x: 0, y: 120 }, data: { kind: "trigger", trigger }, deletable: false }
  ];
  const edges: Edge[] = [];
  let previous = TRIGGER_ID;
  steps.forEach((step, index) => {
    nodes.push({ id: step.id, type: "step", position: { x: (index + 1) * SPACING, y: 120 }, data: { kind: "step", step } });
    edges.push(edge(previous, step.id));
    previous = step.id;
  });
  return { nodes, edges };
}

export function validateWorkflow(name: string, trigger: string, steps: Step[]): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 120) return "Name must be between 2 and 120 characters.";
  if (!TRIGGERS.some(item => item.id === trigger)) return "Choose a trigger for this workflow.";
  if (steps.length < 1) return "Add at least one task.";
  if (steps.length > MAX_STEPS) return "Use at most " + MAX_STEPS + " steps.";
  if (!steps.some(step => step.type === "task.create")) return "Add at least one task.";
  if (steps.filter(step => step.type === "approval.request").length > 1) return "Use at most one approval step.";
  if (steps.some((step, index) => step.type === "approval.request" && index !== 0)) return "Approval must come right after the trigger.";
  for (const step of steps) {
    if (step.type === "task.create") {
      const title = String(step.payload.title ?? "").trim();
      if (title.length < 2 || title.length > 240) return "Each task needs a title between 2 and 240 characters.";
      if (String(step.payload.description ?? "").length > 4000) return "Task details must be 4,000 characters or fewer.";
    } else if (step.type === "approval.request") {
      if ((step.reason ?? "").trim().length < 2) return "The approval step needs a request message.";
      if ((step.reason ?? "").length > 2000) return "Approval wording must be 2,000 characters or fewer.";
    } else if (step.type === "webhook.call") {
      const url = String(step.payload.url ?? "").trim();
      if (!url.startsWith("https://") || url.length > 2000) return "Webhook addresses must start with https:// and be 2,000 characters or fewer.";
      try {
        new URL(url);
      } catch {
        return "Enter a valid webhook address, for example https://example.com/hook.";
      }
      if (String(step.payload.label ?? "").length > 120) return "Webhook labels must be 120 characters or fewer.";
    } else {
      return "This workflow contains an unsupported step.";
    }
  }
  return null;
}

function TriggerNode({ data, selected }: NodeProps<FlowNode>) {
  return (
    <div className={"w-[220px] rounded-xl border bg-surface-soft px-4 py-3 " + (selected ? "border-accent" : "border-line")}>
      <div className="flex items-center gap-2 text-accent-strong"><Zap size={14}/><span className="text-[10px] font-semibold uppercase tracking-wider">Trigger</span></div>
      <p className="mt-2 text-xs font-semibold">{triggerLabel(data.trigger ?? "lead.created")}</p>
      <Handle type="source" position={Position.Right} className="!bg-accent"/>
    </div>
  );
}

function StepNode({ data, selected }: NodeProps<FlowNode>) {
  const step = data.step;
  const type = step?.type;
  const isApproval = type === "approval.request";
  const isWebhook = type === "webhook.call";
  const label = isApproval ? "Approval" : isWebhook ? "Call a webhook" : "Create a task";
  const title = isApproval
    ? (step?.reason ?? "Approval")
    : isWebhook
      ? String(step?.payload.label || hostOf(step?.payload.url))
      : String(step?.payload.title ?? "Untitled task");
  return (
    <div className={"w-[220px] rounded-xl border bg-canvas px-4 py-3 shadow-sm " + (selected ? "border-accent" : "border-line")}>
      <Handle type="target" position={Position.Left} className="!bg-accent"/>
      <div className="flex items-center gap-2 text-accent-strong">
        {isApproval ? <ShieldQuestion size={14}/> : isWebhook ? <Globe size={14}/> : <ListChecks size={14}/>}
        <span className="text-[10px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p className="mt-2 truncate text-xs font-semibold">{title}</p>
      <Handle type="source" position={Position.Right} className="!bg-accent"/>
    </div>
  );
}

const nodeTypes = { trigger: TriggerNode, step: StepNode };

export default function WorkflowBuilder({ initialName, initialDescription, initialTrigger, initialSteps, saving, onCancel, onSave }: Props) {
  const [seed] = useState(() => buildGraph(initialTrigger, initialSteps));
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(seed.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(seed.edges);
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const triggerNode = nodes.find(node => node.id === TRIGGER_ID);
  const trigger = triggerNode?.data.trigger ?? "lead.created";
  const stepNodes = nodes.filter(node => node.id !== TRIGGER_ID);
  const stepCount = stepNodes.length;
  const hasApproval = stepNodes.some(node => node.data.step?.type === "approval.request");
  const selectedNode = stepNodes.find(node => node.id === selectedId) ?? null;
  const triggerSelected = selectedId === TRIGGER_ID;

  function setTrigger(next: string) {
    setNodes(current => current.map(node => node.id === TRIGGER_ID ? { ...node, data: { ...node.data, trigger: next } } : node));
    setError("");
  }

  function addStep(kind: "approval" | "task" | "webhook") {
    if (kind === "approval" && hasApproval) return;
    if (stepCount >= MAX_STEPS) { setError("Use at most " + MAX_STEPS + " steps."); return; }
    const step = kind === "approval" ? approvalStep() : kind === "webhook" ? webhookStep() : taskStep();
    const newNode: FlowNode = { id: step.id, type: "step", position: { x: 0, y: 0 }, data: { kind: "step", step } };
    const result = walk(edges);
    const order = "order" in result ? result.order : [];
    const last = order[order.length - 1] ?? TRIGGER_ID;
    let nextEdges: Edge[];
    if (kind === "approval") {
      const first = edges.find(item => item.source === TRIGGER_ID)?.target;
      nextEdges = edges.filter(item => item.source !== TRIGGER_ID);
      nextEdges.push(edge(TRIGGER_ID, step.id));
      if (first) nextEdges.push(edge(step.id, first));
    } else {
      nextEdges = [...edges, edge(last, step.id)];
    }
    setEdges(nextEdges);
    setNodes(layoutChain([...nodes, newNode], nextEdges));
    setSelectedId(step.id);
    setError("");
  }

  function handleConnect(connection: Connection) {
    if (!connection.source || !connection.target) return;
    if (connection.target === TRIGGER_ID || connection.source === connection.target) return;
    const kept = edges.filter(item => item.source !== connection.source && item.target !== connection.target);
    const nextEdges = addEdge(connection, kept);
    setEdges(nextEdges);
    setNodes(layoutChain(nodes, nextEdges));
    setError("");
  }

  function removeStep(id: string) {
    const incoming = edges.find(item => item.target === id)?.source;
    const outgoing = edges.find(item => item.source === id)?.target;
    let nextEdges = edges.filter(item => item.source !== id && item.target !== id);
    if (incoming && outgoing) nextEdges = [...nextEdges, edge(incoming, outgoing)];
    setEdges(nextEdges);
    setNodes(layoutChain(nodes.filter(node => node.id !== id), nextEdges));
    setSelectedId(null);
    setError("");
  }

  function updateSelected(patch: Partial<Step>, payloadPatch?: Record<string, unknown>) {
    if (!selectedNode) return;
    const id = selectedNode.id;
    setNodes(current => current.map(node => {
      if (node.id !== id || !node.data.step) return node;
      const step = node.data.step;
      const updated: Step = { ...step, ...patch, payload: payloadPatch ? { ...step.payload, ...payloadPatch } : step.payload };
      return { ...node, data: { ...node.data, step: updated } };
    }));
    setError("");
  }

  function submit() {
    const result = walk(edges);
    if ("error" in result) { setError(result.error); return; }
    if (result.order.length !== stepCount) { setError("Connect every step into one chain that starts at the trigger."); return; }
    const steps: Step[] = [];
    for (const id of result.order) {
      const step = nodes.find(node => node.id === id)?.data.step;
      if (step) steps.push(step);
    }
    const problem = validateWorkflow(name, trigger, steps);
    if (problem) { setError(problem); return; }
    onSave({ name: name.trim(), description: description.trim() || null, trigger, steps });
  }

  return (
    <section className="panel mt-5 p-5">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onCancel} className="inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-ink"><ArrowLeft size={13}/>Back to workflows</button>
        <div className="flex gap-2">
          <button onClick={onCancel} className="rounded-lg border border-line px-3 py-2 text-[11px]">Cancel</button>
          <button onClick={submit} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas disabled:opacity-60">{saving && <LoaderCircle className="animate-spin" size={13}/>}Save workflow</button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-[11px] font-medium">Workflow name<input value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="New lead follow-up" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
        <label className="text-[11px] font-medium">Description<input value={description} maxLength={500} onChange={e => setDescription(e.target.value)} placeholder="What this workflow is for" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-[#F8E9E1] px-3 py-2 text-xs text-[#843E2C]">{error}</p>}

      <div className="mt-5 grid gap-4 lg:grid-cols-[200px_1fr]">
        <aside className="space-y-2">
          <p className="eyebrow">Add a step</p>
          <button disabled={hasApproval || stepCount >= MAX_STEPS} onClick={() => addStep("approval")} className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left text-xs hover:bg-surface-soft disabled:opacity-40"><ShieldQuestion size={14}/>Ask for approval</button>
          <button disabled={stepCount >= MAX_STEPS} onClick={() => addStep("task")} className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left text-xs hover:bg-surface-soft disabled:opacity-40"><ListChecks size={14}/>Create a task</button>
          <button disabled={stepCount >= MAX_STEPS} onClick={() => addStep("webhook")} className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left text-xs hover:bg-surface-soft disabled:opacity-40"><Globe size={14}/>Call a webhook</button>
          <p className="pt-2 text-[10px] leading-4 text-muted">Click the trigger to change when this workflow runs. Drag from the right dot of one step to the left dot of the next to connect them. Up to {MAX_STEPS} steps.</p>
        </aside>

        <div className="h-[420px] overflow-hidden rounded-xl border border-line bg-surface-soft">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={handleConnect}
            onNodeClick={(_, node) => setSelectedId(node.id)}
            onPaneClick={() => setSelectedId(null)}
            deleteKeyCode={null}
            fitView
            fitViewOptions={{ padding: 0.3 }}
          >
            <Background/>
            <Controls showInteractive={false}/>
          </ReactFlow>
        </div>
      </div>

      {triggerSelected && (
        <div className="mt-5 rounded-xl bg-surface-soft p-4">
          <p className="text-xs font-semibold">Trigger</p>
          <p className="mt-1 text-[10px] text-muted">The workflow starts when this happens in your workspace.</p>
          <label className="mt-3 block text-[11px] font-medium">When
            <select value={trigger} onChange={e => setTrigger(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs">
              {["Demand", "Revenue", "Cash", "Delivery", "Control"].map(area => (
                <optgroup key={area} label={area}>
                  {TRIGGERS.filter(item => item.area === area).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
      )}

      {selectedNode?.data.step ? (
        <div className="mt-5 rounded-xl bg-surface-soft p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold">{selectedNode.data.step.type === "approval.request" ? "Approval step" : selectedNode.data.step.type === "webhook.call" ? "Webhook step" : "Task step"}</p>
            <button onClick={() => removeStep(selectedNode.id)} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-2 text-[11px] text-[#843E2C]"><Trash2 size={13}/>Remove</button>
          </div>
          {selectedNode.data.step.type === "task.create" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-medium sm:col-span-2">Task title<input maxLength={240} value={String(selectedNode.data.step.payload.title ?? "")} onChange={e => updateSelected({}, { title: e.target.value })} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
              <label className="text-[11px] font-medium sm:col-span-2">Task details<textarea rows={2} maxLength={4000} value={String(selectedNode.data.step.payload.description ?? "")} onChange={e => updateSelected({}, { description: e.target.value || null })} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
              <label className="text-[11px] font-medium">Priority<select value={String(selectedNode.data.step.payload.priority ?? "normal")} onChange={e => updateSelected({}, { priority: e.target.value })} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs">{priorities.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
              <label className="flex items-end gap-2 pb-2 text-[11px]"><input type="checkbox" checked={Boolean(selectedNode.data.step.payload.assign_to_lead_owner)} onChange={e => updateSelected({}, { assign_to_lead_owner: e.target.checked })}/>Assign to the lead's owner</label>
            </div>
          )}
          {selectedNode.data.step.type === "approval.request" && (
            <div className="mt-4">
              <label className="text-[11px] font-medium">Approval request<textarea rows={2} maxLength={2000} value={selectedNode.data.step.reason ?? ""} onChange={e => updateSelected({ reason: e.target.value })} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
              <p className="mt-2 text-[10px] text-muted">The workflow pauses here until an owner or admin approves or rejects it.</p>
            </div>
          )}
          {selectedNode.data.step.type === "webhook.call" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-medium sm:col-span-2">Webhook address<input maxLength={2000} value={String(selectedNode.data.step.payload.url ?? "")} onChange={e => updateSelected({}, { url: e.target.value })} placeholder="https://example.com/your-hook" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
              <label className="text-[11px] font-medium sm:col-span-2">Label<input maxLength={120} value={String(selectedNode.data.step.payload.label ?? "")} onChange={e => updateSelected({}, { label: e.target.value })} placeholder="Notify my system" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
              <p className="text-[10px] leading-4 text-muted sm:col-span-2">Sends the event's details as JSON to this address. It must be https, and private or internal addresses are refused.</p>
            </div>
          )}
        </div>
      ) : !triggerSelected && (
        <p className="mt-5 text-xs text-muted">Select the trigger or a step on the canvas to edit it.</p>
      )}
    </section>
  );
}
