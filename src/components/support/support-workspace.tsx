"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Send, MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable, FilterDropdown, FormModal } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

const QUICK_TEMPLATES: Record<string, string> = {
  greeting: "Hello! Thank you for contacting EMS Enterprise Support. I am reviewing your request and will assist you shortly.",
  followup: "Checking in with an update on your ticket. Could you please confirm if the latest changes resolved the issue?",
  technical: "Our engineering team has investigated the technical behavior and applied a configuration fix.",
  closing: "This ticket has been resolved. Please let us know if you need any further assistance.",
};

export function SupportWorkspace({
  roleMode,
}: {
  roleMode: "customer" | "staff" | "telemarketing";
}) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);

  const [form, setForm] = useState({
    subject: "",
    category: "general",
    priority: "MEDIUM",
    description: "",
    preferredCallTime: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/support${qs}`, { cache: "no-store" });
      if (res.ok) setTickets((await res.json()).tickets || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const openTicket = async (id: string) => {
    const res = await fetch(`/api/support/${id}`, { cache: "no-store" });
    if (res.ok) setActiveTicket((await res.json()).ticket);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        preferredCallTime: form.preferredCallTime || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) toast.error(d.error || "Failed to create ticket");
    else {
      toast.success(`Ticket ${d.ticket.ticketCode} created`);
      setCreateOpen(false);
      setForm({ subject: "", category: "general", priority: "MEDIUM", description: "", preferredCallTime: "" });
      load();
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    const res = await fetch(`/api/support/${activeTicket.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: replyText, isInternalNote }),
    });
    if (res.ok) {
      setReplyText("");
      setIsInternalNote(false);
      openTicket(activeTicket.id);
      toast.success("Message sent");
    }
  };

  const updateStatus = async (status: string) => {
    if (!activeTicket) return;
    const res = await fetch(`/api/support/${activeTicket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success("Status updated");
      openTicket(activeTicket.id);
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {roleMode === "customer"
              ? "Support System"
              : roleMode === "telemarketing"
                ? "Support Integration"
                : "Customer Service & Support"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Ticket-based support communications, internal notes &amp; status tracking
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New Ticket
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>Support Tickets ({tickets.length})</CardTitle>
          <FilterDropdown
            value={statusFilter}
            onChange={setStatusFilter}
            className="w-48"
            options={[
              { label: "All Statuses", value: "" },
              { label: "Open", value: "OPEN" },
              { label: "In Progress", value: "IN_PROGRESS" },
              { label: "Waiting on Customer", value: "WAITING_FOR_CUSTOMER" },
              { label: "Resolved", value: "RESOLVED" },
              { label: "Closed", value: "CLOSED" },
            ]}
          />
        </CardHeader>
        <CardContent>
          <DataTable
            loading={loading}
            data={tickets}
            columns={[
              { key: "code", header: "Ticket ID", render: (t) => <span className="font-mono text-xs">{t.ticketCode}</span> },
              { key: "subject", header: "Subject", render: (t) => <span className="font-medium">{t.subject}</span> },
              { key: "cat", header: "Category", render: (t) => t.category },
              { key: "prio", header: "Priority", render: (t) => <StatusBadge status={t.priority} /> },
              { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
              { key: "upd", header: "Updated", render: (t) => new Date(t.updatedAt).toLocaleString() },
              {
                key: "act",
                header: "Thread",
                render: (t) => (
                  <Button size="sm" variant="outline" onClick={() => openTicket(t.id)}>
                    <MessageSquare className="h-3.5 w-3.5" /> Open ({t._count?.messages || 0})
                  </Button>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>

      <FormModal open={createOpen} onOpenChange={setCreateOpen} title="Create Support Ticket">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="space-y-1">
            <Label>Subject *</Label>
            <Input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="general">General Inquiry</option>
                <option value="project">Project Related</option>
                <option value="billing">Billing / Payment</option>
                <option value="technical">Technical Support</option>
                <option value="telemarketing">Telemarketing Follow-up</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Priority</Label>
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Preferred Callback Time (Optional)</Label>
            <Input type="datetime-local" value={form.preferredCallTime} onChange={(e) => setForm({ ...form, preferredCallTime: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Description *</Label>
            <Textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Submit Ticket</Button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={Boolean(activeTicket)}
        onOpenChange={(o) => !o && setActiveTicket(null)}
        title={activeTicket ? `${activeTicket.ticketCode} — ${activeTicket.subject}` : "Ticket"}
      >
        {activeTicket && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <StatusBadge status={activeTicket.status} />
                <StatusBadge status={activeTicket.priority} />
              </div>
              {roleMode !== "customer" && (
                <Select
                  value={activeTicket.status}
                  onChange={(e) => updateStatus(e.target.value)}
                  className="w-48 h-8 text-xs"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="WAITING_FOR_CUSTOMER">Waiting for Customer</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </Select>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 border rounded-lg p-3 bg-muted/20">
              {(activeTicket.messages || []).map((m: any) => (
                <div
                  key={m.id}
                  className={`rounded-lg p-2.5 text-xs border ${
                    m.isInternalNote ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300" : "bg-card"
                  }`}
                >
                  <div className="flex justify-between font-semibold">
                    <span>
                      {m.sender?.fullName} {m.isInternalNote ? "(Internal Note)" : ""}
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap">{m.message}</p>
                </div>
              ))}
            </div>

            <form onSubmit={sendReply} className="space-y-2">
              {roleMode !== "customer" && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setReplyText(QUICK_TEMPLATES[e.target.value] || "");
                    }}
                    className="w-56 h-8 text-xs"
                  >
                    <option value="">Insert quick response template...</option>
                    <option value="greeting">Initial Greeting</option>
                    <option value="followup">Follow-up Response</option>
                    <option value="technical">Technical Support</option>
                    <option value="closing">Closing Response</option>
                  </Select>
                  <label className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                    />
                    Internal note (hidden from customer)
                  </label>
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply..."
                />
                <Button type="submit" size="sm">
                  <Send className="h-3.5 w-3.5" /> Send
                </Button>
              </div>
            </form>
          </div>
        )}
      </FormModal>
    </div>
  );
}
