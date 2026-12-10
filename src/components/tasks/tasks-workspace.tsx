"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  CheckCircle2,
  RotateCcw,
  Send,
  MessageSquare,
  Paperclip,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  DataTable,
  FilterDropdown,
  FormModal,
} from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

export function TasksWorkspace({
  mode,
}: {
  mode: "admin" | "manager" | "employee";
}) {
  const canCreate = mode === "admin" || mode === "manager";
  const [tasks, setTasks] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [detailTask, setDetailTask] = useState<any | null>(null);
  const [commentText, setCommentText] = useState("");
  const [acceptDeadline, setAcceptDeadline] = useState("");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "Development",
    assignedToId: "",
    priority: "MEDIUM",
    deliveryDeadline: "",
    estimatedHours: "8",
    managerComments: "",
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(priorityFilter ? { priority: priorityFilter } : {}),
        ...(employeeFilter ? { employeeId: employeeFilter } : {}),
        ...(dateFilter ? { to: dateFilter } : {}),
      });
      const res = await fetch(`/api/tasks?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setTasks((await res.json()).tasks || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, employeeFilter, dateFilter]);

  useEffect(() => {
    loadTasks();
    if (canCreate) {
      fetch("/api/employees?pageSize=100")
        .then((r) => (r.ok ? r.json() : { employees: [] }))
        .then((d) => setEmployees(d.employees || []));
    }
  }, [loadTasks, canCreate]);

  const openDetail = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setDetailTask(d.task);
      setAcceptDeadline(
        d.task.deliveryDeadline
          ? new Date(d.task.deliveryDeadline).toISOString().slice(0, 16)
          : ""
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          estimatedHours: Number(form.estimatedHours) || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Failed to create task");
        return;
      }
      toast.success("Task created and assigned");
      setCreateOpen(false);
      setForm({
        title: "",
        description: "",
        category: "Development",
        assignedToId: "",
        priority: "MEDIUM",
        deliveryDeadline: "",
        estimatedHours: "8",
        managerComments: "",
      });
      loadTasks();
    } finally {
      setSaving(false);
    }
  };

  const performAction = async (
    taskId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Action failed");
      return;
    }
    toast.success(successMsg);
    await loadTasks();
    if (detailTask?.id === taskId) openDetail(taskId);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask || !commentText.trim()) return;
    const res = await fetch(`/api/tasks/${detailTask.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: commentText }),
    });
    if (res.ok) {
      setCommentText("");
      openDetail(detailTask.id);
      toast.success("Comment posted");
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detailTask) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/tasks/${detailTask.id}/attachments`, {
      method: "POST",
      body: fd,
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Upload failed");
    } else {
      toast.success("Attachment uploaded");
      openDetail(detailTask.id);
    }
  };

  const handleDelete = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Task deleted");
      loadTasks();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {mode === "employee" ? "My Tasks" : "Task Management"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Track assignments, deadlines, progress, submissions &amp; reviews
          </p>
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Assign Task
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Task Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <FilterDropdown
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { label: "All Statuses", value: "" },
                { label: "Not Started", value: "NOT_STARTED" },
                { label: "Pending", value: "PENDING" },
                { label: "Accepted", value: "ACCEPTED" },
                { label: "In Progress", value: "IN_PROGRESS" },
                { label: "Under Review", value: "UNDER_REVIEW" },
                { label: "Completed", value: "COMPLETED" },
                { label: "Overdue", value: "OVERDUE" },
              ]}
            />
            <FilterDropdown
              value={priorityFilter}
              onChange={setPriorityFilter}
              options={[
                { label: "All Priorities", value: "" },
                { label: "High", value: "HIGH" },
                { label: "Medium", value: "MEDIUM" },
                { label: "Low", value: "LOW" },
              ]}
            />
            {canCreate && (
              <FilterDropdown
                value={employeeFilter}
                onChange={setEmployeeFilter}
                options={[
                  { label: "All Employees", value: "" },
                  ...employees.map((e) => ({ label: e.fullName, value: e.id })),
                ]}
              />
            )}
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              title="Deadline before date"
            />
          </div>

          <DataTable
            loading={loading}
            data={tasks}
            columns={[
              { key: "code", header: "ID", render: (t) => <span className="font-mono text-xs">{t.taskCode}</span> },
              {
                key: "title",
                header: "Task",
                render: (t) => (
                  <div>
                    <button
                      type="button"
                      onClick={() => openDetail(t.id)}
                      className="font-medium text-left hover:text-primary hover:underline cursor-pointer"
                    >
                      {t.title}
                    </button>
                    <p className="text-xs text-muted-foreground">{t.category}</p>
                  </div>
                ),
              },
              { key: "assignee", header: "Assignee", render: (t) => t.assignedTo?.fullName || "-" },
              { key: "priority", header: "Priority", render: (t) => <StatusBadge status={t.priority} /> },
              {
                key: "deadline",
                header: "Deadline",
                render: (t) => new Date(t.deliveryDeadline).toLocaleString(),
              },
              { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
              {
                key: "progress",
                header: "Progress",
                render: (t) => (
                  <div className="flex items-center gap-2 min-w-[130px]">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={t.progress}
                      disabled={t.status === "COMPLETED"}
                      onChange={(e) =>
                        performAction(
                          t.id,
                          { progress: Number(e.target.value) },
                          "Progress updated"
                        )
                      }
                      className="w-20 accent-primary"
                    />
                    <span className="text-xs font-medium">{t.progress}%</span>
                  </div>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (t) => (
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="sm" onClick={() => openDetail(t.id)}>
                      <MessageSquare className="h-3.5 w-3.5" /> Details
                    </Button>
                    {mode === "employee" &&
                      (t.status === "PENDING" || t.status === "NOT_STARTED") && (
                        <Button
                          size="sm"
                          onClick={() =>
                            performAction(t.id, { action: "ACCEPT" }, "Task accepted")
                          }
                        >
                          Accept
                        </Button>
                      )}
                    {mode === "employee" &&
                      t.status !== "COMPLETED" &&
                      t.status !== "UNDER_REVIEW" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            performAction(
                              t.id,
                              { action: "SUBMIT" },
                              "Submitted for manager review"
                            )
                          }
                        >
                          <Send className="h-3.5 w-3.5" /> Submit
                        </Button>
                      )}
                    {canCreate && t.status !== "COMPLETED" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            performAction(t.id, { action: "APPROVE" }, "Task approved")
                          }
                          title="Approve Completion"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            performAction(
                              t.id,
                              { action: "REQUEST_REVISION" },
                              "Revision requested"
                            )
                          }
                          title="Request Revision"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                        </Button>
                      </>
                    )}
                    {mode === "admin" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(t.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>

      {/* Create Task Modal */}
      <FormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Assign New Task"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1">
            <Label>Task Title *</Label>
            <Input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Description</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Assign To *</Label>
              <Select
                required
                value={form.assignedToId}
                onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Priority *</Label>
              <Select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Delivery Deadline *</Label>
              <Input
                type="datetime-local"
                required
                value={form.deliveryDeadline}
                onChange={(e) => setForm({ ...form, deliveryDeadline: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <Input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Manager Remarks</Label>
            <Input
              value={form.managerComments}
              onChange={(e) => setForm({ ...form, managerComments: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Assigning..." : "Create Task"}
            </Button>
          </div>
        </form>
      </FormModal>

      {/* Task Details Modal */}
      <FormModal
        open={Boolean(detailTask)}
        onOpenChange={(o) => !o && setDetailTask(null)}
        title={detailTask ? `${detailTask.taskCode} — ${detailTask.title}` : "Task"}
      >
        {detailTask && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={detailTask.status} />
              <StatusBadge status={detailTask.priority} />
              <span className="text-xs text-muted-foreground self-center">
                Assigned to {detailTask.assignedTo?.fullName}
              </span>
            </div>
            <p className="text-muted-foreground">{detailTask.description || "No description."}</p>

            {mode === "employee" && detailTask.status !== "COMPLETED" && (
              <div className="rounded-lg border p-3 space-y-2 bg-muted/30">
                <Label>Accept / Update Delivery Deadline</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    type="datetime-local"
                    value={acceptDeadline}
                    onChange={(e) => setAcceptDeadline(e.target.value)}
                    className="w-auto"
                  />
                  <Button
                    size="sm"
                    onClick={() =>
                      performAction(
                        detailTask.id,
                        { action: "ACCEPT", deliveryDeadline: acceptDeadline },
                        "Task accepted with delivery deadline"
                      )
                    }
                  >
                    Accept &amp; Save Deadline
                  </Button>
                </div>
              </div>
            )}

            <div className="border-t pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold">Attachments ({detailTask.attachments?.length || 0})</span>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-primary cursor-pointer hover:underline">
                  <Paperclip className="h-3.5 w-3.5" />
                  Upload File
                  <input type="file" className="hidden" onChange={handleUploadAttachment} />
                </label>
              </div>
              <div className="space-y-1">
                {(detailTask.attachments || []).map((a: any) => (
                  <div key={a.id} className="text-xs flex justify-between border rounded px-2.5 py-1.5">
                    <span>{a.fileName}</span>
                    <span className="text-muted-foreground">{(a.fileSize / 1024).toFixed(1)} KB</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t pt-3 space-y-2">
              <span className="font-semibold">Comments &amp; History</span>
              <div className="max-h-48 overflow-y-auto space-y-2">
                {(detailTask.comments || []).map((c: any) => (
                  <div key={c.id} className="rounded-lg border p-2.5 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{c.author?.fullName}</span>
                      <span className="text-muted-foreground">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1">{c.content}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <Input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment or status update..."
                />
                <Button type="submit" size="sm">Post</Button>
              </form>
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}
