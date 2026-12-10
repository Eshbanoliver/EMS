"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MessageSquareHeart, Star, CheckCircle2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { DataTable, FilterDropdown, FormModal, SearchBar } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

export function FeedbackWorkspace() {
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [activeItem, setActiveItem] = useState<any | null>(null);
  const [responseText, setResponseText] = useState("");
  const [newStatus, setNewStatus] = useState("RESPONDED");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/feedback?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setFeedbacks((await res.json()).feedbacks || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const submitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/feedback/${activeItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: responseText, status: newStatus }),
      });
      if (res.ok) {
        toast.success("Feedback updated");
        setActiveItem(null);
        load();
      } else {
        toast.error("Failed to respond");
      }
    } finally {
      setSaving(false);
    }
  };

  const avgRating =
    feedbacks.length > 0
      ? (feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Customer Feedback Management</h1>
        <p className="text-sm text-muted-foreground">
          Review client ratings, respond to issues &amp; track resolution status
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard title="Total Feedback" value={feedbacks.length} icon={MessageSquareHeart} tone="primary" />
        <DashboardCard title="Average Rating" value={`${avgRating} / 5`} icon={Star} tone="success" />
        <DashboardCard
          title="Urgent / Pending"
          value={feedbacks.filter((f) => f.status === "PENDING" || f.status === "URGENT").length}
          icon={AlertTriangle}
          tone="warning"
        />
        <DashboardCard
          title="Resolved"
          value={feedbacks.filter((f) => f.status === "RESOLVED" || f.status === "RESPONDED").length}
          icon={CheckCircle2}
          tone="success"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Feedback Inbox</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 mb-5">
            <SearchBar value={search} onChange={setSearch} placeholder="Search customer or category..." className="w-72" />
            <FilterDropdown
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-44"
              options={[
                { label: "All Statuses", value: "" },
                { label: "Pending", value: "PENDING" },
                { label: "Responded", value: "RESPONDED" },
                { label: "Urgent", value: "URGENT" },
                { label: "Resolved", value: "RESOLVED" },
              ]}
            />
          </div>

          <DataTable
            loading={loading}
            data={feedbacks}
            columns={[
              { key: "customer", header: "Customer", render: (f) => <span className="font-medium">{f.customerName}</span> },
              { key: "cat", header: "Category", render: (f) => f.category },
              { key: "rating", header: "Rating", render: (f) => `${f.rating}/5 ★` },
              { key: "desc", header: "Feedback", render: (f) => <span className="line-clamp-2 max-w-xs">{f.description}</span> },
              { key: "prio", header: "Priority", render: (f) => <StatusBadge status={f.priority} /> },
              { key: "status", header: "Status", render: (f) => <StatusBadge status={f.status} /> },
              {
                key: "act",
                header: "Actions",
                render: (f) => (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveItem(f);
                      setResponseText(f.response || "");
                      setNewStatus(f.status === "PENDING" ? "RESPONDED" : f.status);
                    }}
                  >
                    Respond
                  </Button>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>

      <FormModal
        open={Boolean(activeItem)}
        onOpenChange={(o) => !o && setActiveItem(null)}
        title={activeItem ? `Feedback from ${activeItem.customerName}` : "Feedback"}
      >
        {activeItem && (
          <form onSubmit={submitResponse} className="space-y-4 text-sm">
            <div className="rounded-lg border p-3 bg-muted/40">
              <p className="font-semibold">{activeItem.category} ({activeItem.rating}/5 ★)</p>
              <p className="mt-1 text-muted-foreground">{activeItem.description}</p>
            </div>
            <div className="space-y-1">
              <Label>Resolution Status</Label>
              <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                <option value="PENDING">Pending</option>
                <option value="RESPONDED">Responded</option>
                <option value="URGENT">Urgent</option>
                <option value="RESOLVED">Resolved</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Response</Label>
              <Textarea
                required
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder="Write official response..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setActiveItem(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Response"}</Button>
            </div>
          </form>
        )}
      </FormModal>
    </div>
  );
}
