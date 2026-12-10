"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, CalendarDays, Trash2, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable, FormModal } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

export function SchedulingWorkspace({ canManage = true }: { canManage?: boolean }) {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    employeeId: "",
    shiftName: "Morning Shift",
    workDate: new Date().toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "18:00",
    taskTitle: "",
    category: "Shift",
    priority: "MEDIUM",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/schedules?month=${month}`, { cache: "no-store" });
      if (res.ok) setSchedules((await res.json()).schedules || []);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
    if (canManage) {
      fetch("/api/employees?pageSize=100")
        .then((r) => (r.ok ? r.json() : { employees: [] }))
        .then((d) => setEmployees(d.employees || []));
    }
  }, [load, canManage]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Conflict or invalid schedule");
        return;
      }
      toast.success("Schedule assigned");
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    const res = await fetch(`/api/schedules/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success("Schedule updated");
      load();
    }
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/schedules/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Schedule removed");
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Work Scheduling</h1>
          <p className="text-sm text-muted-foreground">
            Conflict-checked shift timings, working days &amp; task allocations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-40"
          />
          {canManage && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Assign Shift
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" />
          <CardTitle>Monthly Schedule ({month})</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            loading={loading}
            data={schedules}
            columns={[
              { key: "date", header: "Work Date", render: (s) => <span className="font-mono text-xs">{s.workDate}</span> },
              { key: "emp", header: "Employee", render: (s) => s.employee?.fullName || "-" },
              { key: "shift", header: "Shift", render: (s) => <span className="font-medium">{s.shiftName}</span> },
              { key: "time", header: "Timing", render: (s) => `${s.startTime} – ${s.endTime}` },
              { key: "task", header: "Task / Focus", render: (s) => s.taskTitle || s.category },
              { key: "priority", header: "Priority", render: (s) => <StatusBadge status={s.priority} /> },
              { key: "status", header: "Status", render: (s) => <StatusBadge status={s.status} /> },
              {
                key: "actions",
                header: "Actions",
                render: (s) =>
                  canManage ? (
                    <div className="flex gap-1">
                      {s.status !== "COMPLETED" && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => updateStatus(s.id, "COMPLETED")}
                          title="Mark Completed"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" onClick={() => remove(s.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        </CardContent>
      </Card>

      <FormModal open={modalOpen} onOpenChange={setModalOpen} title="Assign Employee Shift">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Employee *</Label>
              <Select
                required
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              >
                <option value="">Select team member</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Shift Name *</Label>
              <Input
                required
                value={form.shiftName}
                onChange={(e) => setForm({ ...form, shiftName: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Work Date *</Label>
              <Input
                type="date"
                required
                value={form.workDate}
                onChange={(e) => setForm({ ...form, workDate: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Priority</Label>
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
              <Label>Start Time *</Label>
              <Input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>End Time *</Label>
              <Input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Scheduled Task / Notes</Label>
            <Input
              value={form.taskTitle}
              onChange={(e) => setForm({ ...form, taskTitle: e.target.value })}
              placeholder="Optional focus task for this shift"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Checking Conflicts..." : "Assign Shift"}
            </Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
