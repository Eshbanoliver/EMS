"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, PhoneCall, BellRing, Check, Target } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { ChartCard, DataTable, FilterDropdown, FormModal, SearchBar } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

const LEAD_STATUSES = [
  { key: "NEW", label: "New" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "FOLLOW_UP", label: "Follow-up" },
  { key: "INTERESTED", label: "Interested" },
  { key: "NOT_INTERESTED", label: "Not Interested" },
  { key: "CONVERTED", label: "Converted" },
  { key: "CLOSED", label: "Closed" },
];

export function TelemarketingWorkspace({
  view,
}: {
  view: "leads" | "kanban" | "reminders" | "metrics";
}) {
  const [leads, setLeads] = useState<any[]>([]);
  const [callLogs, setCallLogs] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>({});
  const [reminders, setReminders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [leadModal, setLeadModal] = useState(false);
  const [callLeadTarget, setCallLeadTarget] = useState<any | null>(null);
  const [callOutcome, setCallOutcome] = useState("CONTACTED");
  const [callDuration, setCallDuration] = useState("5");
  const [callNotes, setCallNotes] = useState("");
  const [nextFollowUp, setNextFollowUp] = useState("");

  const [leadForm, setLeadForm] = useState({
    customerName: "",
    company: "",
    phone: "",
    email: "",
    source: "Inbound",
    estimatedValue: "25000",
    notes: "",
  });

  const [remForm, setRemForm] = useState({
    title: "",
    leadId: "",
    remindAt: "",
    priority: "MEDIUM",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const [lRes, rRes] = await Promise.all([
        fetch(`/api/leads?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/leads/reminders", { cache: "no-store" }),
      ]);
      if (lRes.ok) {
        const d = await lRes.json();
        setLeads(d.leads || []);
        setCallLogs(d.callLogs || []);
        setMetrics(d.metrics || {});
      }
      if (rRes.ok) {
        setReminders((await rRes.json()).reminders || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...leadForm,
        estimatedValue: Number(leadForm.estimatedValue) || 0,
      }),
    });
    const d = await res.json();
    if (!res.ok) toast.error(d.error || "Failed to add lead");
    else {
      toast.success("Lead created");
      setLeadModal(false);
      setLeadForm({
        customerName: "",
        company: "",
        phone: "",
        email: "",
        source: "Inbound",
        estimatedValue: "25000",
        notes: "",
      });
      load();
    }
  };

  const updateLeadStatus = async (leadId: string, status: string) => {
    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success(`Lead moved to ${status.replace("_", " ")}`);
      load();
    }
  };

  const handleLogCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callLeadTarget) return;
    const res = await fetch("/api/leads/calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: callLeadTarget.id,
        outcome: callOutcome,
        durationMinutes: Number(callDuration) || 0,
        notes: callNotes,
        nextFollowUp: nextFollowUp || null,
      }),
    });
    if (res.ok) {
      toast.success("Call logged and lead status updated");
      setCallLeadTarget(null);
      setCallNotes("");
      load();
    } else {
      toast.error("Failed to save call log");
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/leads/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...remForm,
        leadId: remForm.leadId || null,
      }),
    });
    if (res.ok) {
      toast.success("Reminder scheduled");
      setRemForm({ title: "", leadId: "", remindAt: "", priority: "MEDIUM" });
      load();
    }
  };

  const completeReminder = async (id: string) => {
    const res = await fetch("/api/leads/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isCompleted: true }),
    });
    if (res.ok) {
      toast.success("Reminder completed");
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {view === "leads"
              ? "Assigned Leads"
              : view === "kanban"
                ? "Call Status Management"
                : view === "reminders"
                  ? "Tasks & Reminders"
                  : "Telemarketing Performance Metrics"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Real-time lead pipeline, call logging &amp; conversion analytics
          </p>
        </div>
        {(view === "leads" || view === "kanban") && (
          <Button size="sm" onClick={() => setLeadModal(true)}>
            <Plus className="h-4 w-4" /> Add Lead
          </Button>
        )}
      </div>

      {view === "leads" && (
        <Card>
          <CardHeader>
            <CardTitle>Lead Directory ({leads.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3 mb-5">
              <SearchBar value={search} onChange={setSearch} placeholder="Search lead or company..." className="w-72" />
              <FilterDropdown
                value={statusFilter}
                onChange={setStatusFilter}
                className="w-48"
                options={[
                  { label: "All Statuses", value: "" },
                  ...LEAD_STATUSES.map((s) => ({ label: s.label, value: s.key })),
                ]}
              />
            </div>

            <DataTable
              loading={loading}
              data={leads}
              columns={[
                { key: "code", header: "Lead ID", render: (l) => <span className="font-mono text-xs">{l.leadCode}</span> },
                {
                  key: "cust",
                  header: "Customer",
                  render: (l) => (
                    <div>
                      <p className="font-medium">{l.customerName}</p>
                      <p className="text-xs text-muted-foreground">{l.company}</p>
                    </div>
                  ),
                },
                { key: "phone", header: "Phone", render: (l) => l.phone },
                { key: "val", header: "Est. Value", render: (l) => formatCurrency(l.estimatedValue || 0) },
                { key: "status", header: "Status", render: (l) => <StatusBadge status={l.status} /> },
                {
                  key: "next",
                  header: "Next Follow-up",
                  render: (l) => (l.nextFollowUp ? new Date(l.nextFollowUp).toLocaleDateString() : "—"),
                },
                {
                  key: "act",
                  header: "Actions",
                  render: (l) => (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCallLeadTarget(l);
                          setCallOutcome(l.status);
                        }}
                      >
                        <PhoneCall className="h-3.5 w-3.5" /> Log Call
                      </Button>
                      <Select
                        value={l.status}
                        onChange={(e) => updateLeadStatus(l.id, e.target.value)}
                        className="w-32 h-8 text-xs"
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s.key} value={s.key}>{s.label}</option>
                        ))}
                      </Select>
                    </div>
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>
      )}

      {view === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {LEAD_STATUSES.map((col) => {
            const colLeads = leads.filter((l) => l.status === col.key);
            return (
              <Card
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const leadId = e.dataTransfer.getData("text/plain");
                  if (leadId) updateLeadStatus(leadId, col.key);
                }}
              >
                <CardHeader className="py-3 px-4 border-b flex flex-row items-center justify-between">
                  <CardTitle className="text-sm">{col.label}</CardTitle>
                  <span className="text-xs font-bold rounded-full bg-muted px-2 py-0.5">
                    {colLeads.length}
                  </span>
                </CardHeader>
                <CardContent className="p-3 space-y-2.5 min-h-[160px]">
                  {colLeads.map((l) => (
                    <div
                      key={l.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", l.id)}
                      className="rounded-lg border p-3 bg-background shadow-xs space-y-1.5 cursor-grab"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm">{l.customerName}</span>
                        <span className="text-[11px] font-mono text-muted-foreground">{l.leadCode}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{l.company} · {l.phone}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs font-semibold">{formatCurrency(l.estimatedValue || 0)}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => {
                            setCallLeadTarget(l);
                            setCallOutcome(l.status);
                          }}
                        >
                          <PhoneCall className="h-3 w-3" /> Call
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {view === "reminders" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Schedule Follow-up Reminder</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateReminder} className="space-y-3">
                <div className="space-y-1">
                  <Label>Reminder Title *</Label>
                  <Input
                    required
                    value={remForm.title}
                    onChange={(e) => setRemForm({ ...remForm, title: e.target.value })}
                    placeholder="e.g., Follow up on proposal"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Lead (Optional)</Label>
                    <Select
                      value={remForm.leadId}
                      onChange={(e) => setRemForm({ ...remForm, leadId: e.target.value })}
                    >
                      <option value="">None</option>
                      {leads.map((l) => (
                        <option key={l.id} value={l.id}>{l.customerName} ({l.company})</option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Priority</Label>
                    <Select
                      value={remForm.priority}
                      onChange={(e) => setRemForm({ ...remForm, priority: e.target.value })}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Remind At *</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={remForm.remindAt}
                    onChange={(e) => setRemForm({ ...remForm, remindAt: e.target.value })}
                  />
                </div>
                <Button type="submit">
                  <BellRing className="h-4 w-4" /> Add Reminder
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>My Reminders ({reminders.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {reminders.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className={r.isCompleted ? "line-through text-muted-foreground" : "font-medium"}>
                      {r.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(r.remindAt).toLocaleString()} {r.lead ? `· ${r.lead.customerName}` : ""}
                    </p>
                  </div>
                  {!r.isCompleted ? (
                    <Button size="sm" variant="outline" onClick={() => completeReminder(r.id)}>
                      <Check className="h-3.5 w-3.5" /> Done
                    </Button>
                  ) : (
                    <StatusBadge status="COMPLETED" />
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {view === "metrics" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <DashboardCard title="Total Leads" value={metrics.totalLeads || 0} icon={Target} tone="primary" />
            <DashboardCard title="Calls Logged" value={metrics.totalCalls || 0} icon={PhoneCall} tone="info" />
            <DashboardCard title="Converted Leads" value={metrics.convertedCount || 0} icon={Check} tone="success" />
            <DashboardCard title="Conversion Rate" value={`${metrics.conversionRate || 0}%`} icon={Target} tone="warning" />
          </div>

          <ChartCard title="Pipeline Stage Distribution">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={LEAD_STATUSES.map((s) => ({
                    stage: s.label,
                    count: leads.filter((l) => l.status === s.key).length,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="stage" fontSize={11} />
                  <YAxis fontSize={12} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Leads" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <Card>
            <CardHeader>
              <CardTitle>Call History ({callLogs.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={callLogs}
                columns={[
                  { key: "lead", header: "Lead", render: (c) => `${c.lead?.customerName} (${c.lead?.company})` },
                  { key: "outcome", header: "Outcome", render: (c) => <StatusBadge status={c.outcome} /> },
                  { key: "dur", header: "Duration", render: (c) => `${c.durationMinutes} min` },
                  { key: "notes", header: "Notes", render: (c) => c.notes || "—" },
                  { key: "at", header: "Called At", render: (c) => new Date(c.calledAt).toLocaleString() },
                ]}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create Lead Modal */}
      <FormModal open={leadModal} onOpenChange={setLeadModal} title="Add New Lead">
        <form onSubmit={handleCreateLead} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Customer Name *</Label>
              <Input required value={leadForm.customerName} onChange={(e) => setLeadForm({ ...leadForm, customerName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Company *</Label>
              <Input required value={leadForm.company} onChange={(e) => setLeadForm({ ...leadForm, company: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Phone *</Label>
              <Input required value={leadForm.phone} onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Source</Label>
              <Input value={leadForm.source} onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Estimated Value</Label>
              <Input type="number" min={0} value={leadForm.estimatedValue} onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Initial Notes</Label>
            <Textarea value={leadForm.notes} onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLeadModal(false)}>Cancel</Button>
            <Button type="submit">Create Lead</Button>
          </div>
        </form>
      </FormModal>

      {/* Call Logging Modal */}
      <FormModal
        open={Boolean(callLeadTarget)}
        onOpenChange={(o) => !o && setCallLeadTarget(null)}
        title={callLeadTarget ? `Log Call — ${callLeadTarget.customerName}` : "Log Call"}
      >
        {callLeadTarget && (
          <form onSubmit={handleLogCall} className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              {callLeadTarget.company} · {callLeadTarget.phone}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Call Outcome</Label>
                <Select value={callOutcome} onChange={(e) => setCallOutcome(e.target.value)}>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Duration (minutes)</Label>
                <Input type="number" step="0.5" min={0} value={callDuration} onChange={(e) => setCallDuration(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Next Follow-up Date (Optional)</Label>
              <Input type="datetime-local" value={nextFollowUp} onChange={(e) => setNextFollowUp(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Call Notes</Label>
              <Textarea value={callNotes} onChange={(e) => setCallNotes(e.target.value)} placeholder="Summary of conversation..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCallLeadTarget(null)}>Cancel</Button>
              <Button type="submit">Save Call Log</Button>
            </div>
          </form>
        )}
      </FormModal>
    </div>
  );
}
