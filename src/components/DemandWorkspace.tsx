import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { Activity, CalendarClock, CheckCircle2, LoaderCircle, MessageSquare, Plus, RefreshCw, Search, Users } from "lucide-react";

type Workspace = { id: string; name: string; default_currency: string; role: string };
type Lead = {
  id: string; full_name: string; email: string | null; phone: string | null;
  source: string | null; source_detail: string | null; status: string; notes: string | null;
  owner_user_id: string | null; next_follow_up_at: string | null; created_at: string; updated_at: string;
};
type Member = { user_id: string; role: string };
type Communication = {
  id: string; lead_id: string; channel: string; direction: string;
  subject: string | null; body: string | null; occurred_at: string; created_by: string | null;
};
const statuses = ["new", "contacted", "qualified", "disqualified", "converted"];
const channels = ["email", "phone", "sms", "chat", "meeting", "social", "other"];

function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function displayDate(value: string | null) {
  if (!value) return "Not scheduled";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
function shortId(value: string | null) {
  return value ? value.slice(0, 8) : "Unassigned";
}

export default function DemandWorkspace({ client, workspace, session }: {
  client: SupabaseClient;
  workspace: Workspace;
  session: Session;
}) {
  const canEdit = ["owner", "admin", "member"].includes(workspace.role);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [exactTotal, setExactTotal] = useState<number | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [communications, setCommunications] = useState<Communication[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("website");
  const [sourceDetail, setSourceDetail] = useState("");
  const [notes, setNotes] = useState("");
  const [owner, setOwner] = useState(session.user.id);
  const [followUp, setFollowUp] = useState("");
  const [editStatus, setEditStatus] = useState("new");
  const [editOwner, setEditOwner] = useState("");
  const [editFollowUp, setEditFollowUp] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [channel, setChannel] = useState("email");
  const [direction, setDirection] = useState("outbound");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const requestId = useRef(crypto.randomUUID());
  const selectedLead = leads.find(item => item.id === selectedId) ?? null;

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
    const [leadResult, memberResult, countResult] = await Promise.all([
      client.from("leads")
        .select("id,full_name,email,phone,source,source_detail,status,notes,owner_user_id,next_follow_up_at,created_at,updated_at")
        .eq("organization_id", workspace.id)
        .order("created_at", { ascending: false }).limit(500),
      client.from("organization_memberships").select("user_id,role")
        .eq("organization_id", workspace.id).order("joined_at", { ascending: true }),
      client.rpc("workspace_record_counts", { p_organization_id: workspace.id })
    ]);
    if (leadResult.error) { setLeads([]); setSelectedId(null); setExactTotal(null); setError("Demand records could not be loaded: " + leadResult.error.message); }
    else {
      const rows = (leadResult.data ?? []) as Lead[];
      setLeads(rows);
      setSelectedId(current => current && rows.some(row => row.id === current) ? current : rows[0]?.id ?? null);
    }
    if (memberResult.error) setError(current => current ? current + " · Team members: " + memberResult.error.message : "Team members could not be loaded: " + memberResult.error.message);
    else setMembers((memberResult.data ?? []) as Member[]);
    if (countResult.error) { setExactTotal(null); setError(current => current || "The exact workspace lead total is temporarily unavailable."); }
    else setExactTotal(Number(countResult.data?.[0]?.lead_count ?? 0));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Demand records could not be refreshed.");
    } finally { setLoading(false); }
  }, [client, workspace.id]);

  useEffect(() => { setLeads([]); setMembers([]); setCommunications([]); setSelectedId(null); setExactTotal(null); }, [workspace.id]);
  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!selectedLead) { setCommunications([]); return; }
    let active = true;
    client.from("communications")
      .select("id,lead_id,channel,direction,subject,body,occurred_at,created_by")
      .eq("organization_id", workspace.id).eq("lead_id", selectedLead.id)
      .order("occurred_at", { ascending: false }).limit(100)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError("Contact history could not be loaded: " + queryError.message);
        else setCommunications((data ?? []) as Communication[]);
      });
    setEditStatus(selectedLead.status);
    setEditOwner(selectedLead.owner_user_id ?? "");
    setEditFollowUp(localDateTime(selectedLead.next_follow_up_at));
    setEditNotes(selectedLead.notes ?? "");
    return () => { active = false; };
  }, [client, workspace.id, selectedLead?.id]);

  const filtered = useMemo(() => leads.filter(lead => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [lead.full_name, lead.email ?? "", lead.phone ?? "", lead.source ?? "", lead.source_detail ?? ""].some(value => value.toLowerCase().includes(term));
    return matchesSearch && (statusFilter === "all" || lead.status === statusFilter) && (sourceFilter === "all" || (lead.source ?? "unknown") === sourceFilter);
  }), [leads, search, statusFilter, sourceFilter]);

  const sourceStats = useMemo(() => {
    const counts = new Map<string, number>();
    leads.forEach(lead => { const key = lead.source || "unknown"; counts.set(key, (counts.get(key) ?? 0) + 1); });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [leads]);
  const dueLeads = useMemo(() => leads.filter(lead => lead.next_follow_up_at && lead.status !== "converted" && lead.status !== "disqualified")
    .sort((a, b) => new Date(a.next_follow_up_at!).getTime() - new Date(b.next_follow_up_at!).getTime()), [leads]);

  async function createLead(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || saving) return;
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2 || cleanName.length > 160) { setError("Enter a name between 2 and 160 characters."); return; }
    if (cleanEmail && (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(cleanEmail))) { setError("Enter a valid email address."); return; }
    if (phone.trim().length > 40 || source.trim().length > 80 || sourceDetail.trim().length > 240 || notes.trim().length > 4000) { setError("One or more fields exceed their allowed length."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: insertError } = await client.from("leads").upsert({
        organization_id: workspace.id, capture_request_id: requestId.current,
        full_name: cleanName, email: cleanEmail || null, phone: phone.trim() || null,
        source: source.trim() || null, source_detail: sourceDetail.trim() || null,
        status: "new", notes: notes.trim() || null, owner_user_id: owner || null,
        created_by: session.user.id, next_follow_up_at: followUp ? new Date(followUp).toISOString() : null
      }, { onConflict: "organization_id,capture_request_id", ignoreDuplicates: true });
      if (insertError) throw insertError;
      requestId.current = crypto.randomUUID();
      setName(""); setEmail(""); setPhone(""); setSource("website"); setSourceDetail(""); setNotes(""); setFollowUp(""); setOwner(session.user.id); setShowCreate(false);
      setNotice("Lead captured and added to the workspace pipeline.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Lead could not be saved."); }
    finally { setSaving(false); }
  }

  async function saveLead(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || !selectedLead || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: updateError } = await client.from("leads").update({
        status: editStatus, owner_user_id: editOwner || null,
        ...(editStatus === "converted" && selectedLead.status !== "converted" ? { converted_at: new Date().toISOString() } : {}),
        next_follow_up_at: editFollowUp ? new Date(editFollowUp).toISOString() : null,
        notes: editNotes.trim() || null
      }).eq("organization_id", workspace.id).eq("id", selectedLead.id);
      if (updateError) throw updateError;
      setNotice("Lead status, ownership and follow-up settings saved.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Lead could not be updated."); }
    finally { setSaving(false); }
  }

  async function logInteraction(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || !selectedLead || saving) return;
    if (!subject.trim() && !body.trim()) { setError("Add a subject or interaction note before saving."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const { error: insertError } = await client.from("communications").insert({
        organization_id: workspace.id, lead_id: selectedLead.id,
        channel, direction, subject: subject.trim() || null, body: body.trim() || null,
        created_by: session.user.id
      });
      if (insertError) throw insertError;
      setSubject(""); setBody("");
      setNotice("Interaction added to the contact history. No message was sent.");
      const { data, error: historyError } = await client.from("communications")
        .select("id,lead_id,channel,direction,subject,body,occurred_at,created_by")
        .eq("organization_id", workspace.id).eq("lead_id", selectedLead.id)
        .order("occurred_at", { ascending: false }).limit(100);
      if (historyError) throw historyError;
      setCommunications((data ?? []) as Communication[]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Interaction could not be saved."); }
    finally { setSaving(false); }
  }

  const total = exactTotal ?? leads.length;
  const newCount = leads.filter(item => item.status === "new").length;
  const qualifiedCount = leads.filter(item => item.status === "qualified").length;
  const overdueCount = dueLeads.filter(item => new Date(item.next_follow_up_at!).getTime() < Date.now()).length;

  return (
    <div className="mt-7 space-y-5" data-testid="demand-workspace">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Captured leads" value={String(total)} detail={exactTotal === null ? "Loaded records; exact total unavailable" : "Exact workspace total"} icon={<Users size={16}/>} />
        <Metric label="New" value={String(newCount)} detail="Awaiting first qualification" icon={<Plus size={16}/>} />
        <Metric label="Qualified" value={String(qualifiedCount)} detail="Marked qualified by your team" icon={<CheckCircle2 size={16}/>} />
        <Metric label="Follow-ups overdue" value={String(overdueCount)} detail="Scheduled time has passed" icon={<CalendarClock size={16}/>} />
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#D8A18D] bg-[#F8E9E1] px-4 py-3 text-xs text-[#843E2C]">{error}<button className="ml-3 underline" onClick={() => setError("")}>Dismiss</button></div>}
      {notice && <div role="status" className="rounded-xl border border-line bg-surface-soft px-4 py-3 text-xs text-ink">{notice}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
        <section className="panel min-w-0 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div><p className="eyebrow">Demand pipeline</p><h2 className="mt-1 font-display text-xl font-semibold">Lead records</h2><p className="mt-1 text-xs text-muted">Every record keeps its acquisition source, owner, status and next action.</p></div>
            {canEdit && <button onClick={() => setShowCreate(value => !value)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-[#FFF8F2] hover:bg-accent-strong"><Plus size={14}/>Capture lead</button>}
          </div>
          {showCreate && <form onSubmit={createLead} className="mt-5 grid gap-3 rounded-xl bg-surface-soft p-4 sm:grid-cols-2" data-testid="demand-create-lead">
            <label className="text-[11px] font-medium">Full name<input required minLength={2} maxLength={160} value={name} onChange={e => setName(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium">Email<input type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="Optional" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium">Phone<input maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} placeholder="Optional" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium">Acquisition source<select value={source} onChange={e => setSource(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"><option value="website">Website</option><option value="referral">Referral</option><option value="social">Social media</option><option value="outbound">Outbound</option><option value="advertising">Advertising</option><option value="event">Event</option><option value="partner">Partner</option><option value="other">Other</option></select></label>
            <label className="text-[11px] font-medium">Source detail / campaign<input maxLength={240} value={sourceDetail} onChange={e => setSourceDetail(e.target.value)} placeholder="Campaign, referrer or landing page" className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium">Assigned to<select value={owner} onChange={e => setOwner(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"><option value="">Unassigned</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.user_id === session.user.id ? "You" : "Member " + shortId(member.user_id)} · {member.role}</option>)}</select></label>
            <label className="text-[11px] font-medium">Next follow-up<input type="datetime-local" value={followUp} onChange={e => setFollowUp(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] font-medium sm:col-span-2">Context / notes<textarea maxLength={4000} rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
            <div className="flex gap-2 sm:col-span-2"><button disabled={saving} className="rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-60">{saving ? "Saving…" : "Save lead"}</button><button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-line px-4 py-2.5 text-xs">Cancel</button></div>
          </form>}

          <div className="mt-5 grid gap-2 sm:grid-cols-[1fr_150px_150px]">
            <label className="relative"><Search size={14} className="absolute left-3 top-3 text-muted"/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, contact or source" className="min-h-10 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-xs"/></label>
            <select aria-label="Filter by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"><option value="all">All statuses</option>{statuses.map(value => <option key={value} value={value}>{value.replace("_", " ")}</option>)}</select>
            <select aria-label="Filter by source" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)} className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-xs"><option value="all">All sources</option>{sourceStats.map(([value]) => <option key={value} value={value}>{value}</option>)}</select>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left">
              <thead><tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><th className="py-3 pr-3">Prospect</th><th className="py-3 pr-3">Source</th><th className="py-3 pr-3">Owner</th><th className="py-3 pr-3">Status</th><th className="py-3 pr-3">Next follow-up</th></tr></thead>
              <tbody className="divide-y divide-line">{filtered.map(lead => <tr key={lead.id} onClick={() => setSelectedId(lead.id)} className={"cursor-pointer " + (selectedId === lead.id ? "bg-surface-soft" : "hover:bg-canvas")} aria-selected={selectedId === lead.id}>
                <td className="py-3 pr-3"><p className="text-xs font-semibold">{lead.full_name}</p><p className="mt-1 text-[10px] text-muted">{lead.email || lead.phone || "No contact details"}</p></td>
                <td className="py-3 pr-3 text-xs capitalize">{lead.source || "Unknown"}{lead.source_detail && <p className="mt-1 max-w-36 truncate text-[10px] text-muted">{lead.source_detail}</p>}</td>
                <td className="py-3 pr-3 text-[10px] text-muted">{lead.owner_user_id === session.user.id ? "You" : shortId(lead.owner_user_id)}</td>
                <td className="py-3 pr-3"><span className="rounded-full bg-surface-soft px-2.5 py-1 text-[10px] capitalize">{lead.status}</span></td>
                <td className="py-3 pr-3 text-[10px] text-muted">{displayDate(lead.next_follow_up_at)}</td>
              </tr>)}{!filtered.length && <tr><td colSpan={5} className="py-8 text-center text-xs text-muted">{loading ? "Loading demand records…" : leads.length ? "No records match these filters." : "No leads have been captured in this workspace. Capture the first lead to start your demand pipeline."}</td></tr>}</tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] text-muted"><span>Showing {filtered.length} of {leads.length} loaded leads · {total} total</span><button onClick={() => void refresh()} className="inline-flex items-center gap-1.5 underline" disabled={loading}><RefreshCw size={12}/>Refresh records</button></div>
        </section>

        <div className="space-y-5">
          <section className="panel p-5"><div className="flex items-center gap-2"><Activity size={15} className="text-accent-strong"/><h2 className="font-display text-lg font-semibold">Source attribution</h2></div><p className="mt-1 text-[10px] text-muted">Lead counts grouped by source across the latest 500 loaded records.</p>
            <div className="mt-4 space-y-3">{sourceStats.length ? sourceStats.map(([label,count]) => <div key={label}><div className="mb-1 flex justify-between text-[10px]"><span className="capitalize">{label}</span><span className="tabular-nums">{count}</span></div><div className="h-2 overflow-hidden rounded-full bg-surface-soft"><div className="h-full rounded-full bg-accent" style={{width: (total ? count / total * 100 : 0) + "%"}}/></div></div>) : <p className="py-5 text-center text-xs text-muted">Source attribution will appear when leads are captured.</p>}</div>
          </section>
          <section className="panel p-5"><div className="flex items-center gap-2"><CalendarClock size={15} className="text-accent-strong"/><h2 className="font-display text-lg font-semibold">Follow-up queue</h2></div><p className="mt-1 text-[10px] text-muted">Scheduled reminders recorded against active leads.</p>
            <div className="mt-3 divide-y divide-line">{dueLeads.slice(0,8).map(lead => <button key={lead.id} onClick={() => setSelectedId(lead.id)} className="flex w-full items-center justify-between gap-3 py-3 text-left"><span className="min-w-0"><span className="block truncate text-xs font-semibold">{lead.full_name}</span><span className="text-[10px] text-muted">{displayDate(lead.next_follow_up_at)}</span></span><span className={"shrink-0 text-[10px] " + (new Date(lead.next_follow_up_at!).getTime() < Date.now() ? "text-[#A64B31]" : "text-muted")}>{new Date(lead.next_follow_up_at!).getTime() < Date.now() ? "Overdue" : "Upcoming"}</span></button>)}{!dueLeads.length && <p className="py-5 text-center text-xs text-muted">No follow-ups scheduled. Add a reminder to a lead record.</p>}</div>
          </section>
        </div>
      </div>

      {selectedLead && <section className="panel p-5" data-testid="demand-lead-detail">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start"><div><p className="eyebrow">Lead workspace</p><h2 className="mt-1 font-display text-xl font-semibold">{selectedLead.full_name}</h2><p className="mt-1 text-xs text-muted">{selectedLead.email || "No email"} · {selectedLead.phone || "No phone"} · Captured {displayDate(selectedLead.created_at)}</p></div><span className="rounded-full bg-surface-soft px-3 py-1.5 text-[10px] capitalize">{selectedLead.status}</span></div>
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <div><h3 className="text-xs font-semibold">Qualification and ownership</h3>{canEdit ? <form onSubmit={saveLead} className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-[11px]">Qualification status<select value={editStatus} onChange={e => setEditStatus(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs">{statuses.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="text-[11px]">Assigned owner<select value={editOwner} onChange={e => setEditOwner(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"><option value="">Unassigned</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.user_id === session.user.id ? "You" : "Member " + shortId(member.user_id)} · {member.role}</option>)}</select></label>
            <label className="text-[11px] sm:col-span-2">Next follow-up<input type="datetime-local" value={editFollowUp} onChange={e => setEditFollowUp(e.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/></label>
            <label className="text-[11px] sm:col-span-2">Lead notes<textarea rows={3} maxLength={4000} value={editNotes} onChange={e => setEditNotes(e.target.value)} className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/></label>
            <button disabled={saving} className="w-fit rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-canvas disabled:opacity-60">{saving ? "Saving…" : "Save lead changes"}</button>
          </form> : <p className="mt-2 text-xs text-muted">Your workspace role is read-only. You can review this lead and its interaction history.</p>}
          <div className="mt-4 rounded-lg bg-surface-soft p-3 text-[10px] text-muted"><p>Acquisition source: <span className="font-semibold capitalize text-ink">{selectedLead.source || "Unknown"}</span></p><p className="mt-1">Source detail: {selectedLead.source_detail || "Not recorded"}</p></div></div>
          <div><div className="flex items-center gap-2"><MessageSquare size={15}/><h3 className="text-xs font-semibold">Contact and response history</h3></div>
            {canEdit && <form onSubmit={logInteraction} className="mt-3 space-y-2 rounded-xl bg-surface-soft p-3">
              <div className="grid grid-cols-2 gap-2"><select value={channel} onChange={e => setChannel(e.target.value)} className="min-h-9 rounded-lg border border-line bg-canvas px-2 text-xs">{channels.map(value => <option key={value} value={value}>{value}</option>)}</select><select value={direction} onChange={e => setDirection(e.target.value)} className="min-h-9 rounded-lg border border-line bg-canvas px-2 text-xs"><option value="outbound">Outbound</option><option value="inbound">Inbound</option><option value="internal">Internal</option></select></div>
              <input value={subject} onChange={e => setSubject(e.target.value)} maxLength={240} placeholder="Subject or interaction title" className="min-h-9 w-full rounded-lg border border-line bg-canvas px-3 text-xs"/>
              <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={4000} rows={2} placeholder="What happened? Record the response or next step." className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/>
              <button disabled={saving} className="rounded-lg bg-ink px-3 py-2 text-[11px] font-semibold text-canvas disabled:opacity-60">{saving ? "Saving…" : "Log interaction"}</button>
              <p className="text-[9px] text-muted">This records an interaction only. It does not send email, SMS or other messages.</p>
            </form>}
            <div className="mt-3 divide-y divide-line">{communications.map(item => <article key={item.id} className="py-3"><div className="flex justify-between gap-2"><p className="text-[11px] font-semibold capitalize">{item.channel} · {item.direction}</p><time className="shrink-0 text-[9px] text-muted">{displayDate(item.occurred_at)}</time></div>{item.subject && <p className="mt-1 text-[11px] font-medium">{item.subject}</p>}{item.body && <p className="mt-1 whitespace-pre-wrap text-[10px] leading-5 text-muted">{item.body}</p>}</article>)}{!communications.length && <p className="py-5 text-center text-xs text-muted">No contact history recorded for this lead yet.</p>}</div>
          </div>
        </div>
      </section>}
      {loading && <div className="flex items-center gap-2 text-[10px] text-muted"><LoaderCircle size={13} className="animate-spin"/>Syncing demand records…</div>}
      {!canEdit && <p className="text-[10px] text-muted">Viewer access: read-only. Lead changes and interaction logging are disabled.</p>}
    </div>
  );
}

function Metric({label,value,detail,icon}:{label:string;value:string;detail:string;icon:ReactNode}) {
  return <section className="panel p-4"><div className="flex items-start justify-between gap-2"><p className="text-xs text-muted">{label}</p><span className="rounded-lg bg-surface-soft p-2 text-accent-strong">{icon}</span></div><p className="mt-5 font-display text-2xl font-semibold">{value}</p><p className="mt-1 text-[10px] text-muted">{detail}</p></section>;
}
