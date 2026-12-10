"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, CheckCircle2, AlertTriangle, Timer, Check, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { DataTable, FilterDropdown } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { calculateRemainingTime } from "@/lib/calculations/timesheet";
import { addDays, format, startOfWeek } from "date-fns";
import { toast } from "sonner";

export function TimesheetWorkspace({ isReviewer = false }: { isReviewer?: boolean }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [timingFilter, setTimingFilter] = useState("all");
  const [nowTick, setNowTick] = useState(() => new Date());

  const currentMonday = useMemo(
    () => format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd"),
    []
  );
  const [weekStart, setWeekStart] = useState(currentMonday);
  const [entries, setEntries] = useState<
    { dateKey: string; breakMinutes: number; workingHours: number; overtimeHours: number; taskSummary: string }[]
  >([]);
  const [savingTs, setSavingTs] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/timesheets", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Single clean countdown interval (prevents duplicate interval leaks from original HTML)
  useEffect(() => {
    const id = setInterval(() => setNowTick(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  // Build 7-day working-hour entries linked with attendance records
  useEffect(() => {
    const start = new Date(`${weekStart}T00:00:00`);
    const existingTs = (data?.workingTimesheets || []).find(
      (w: any) => w.weekStartDate === weekStart
    );
    const attMap = new Map<string, any>(
      (data?.attendanceEntries || []).map((a: any) => [a.dateKey, a])
    );
    const entryMap = new Map<string, any>(
      (existingTs?.entries || []).map((e: any) => [e.dateKey, e])
    );

    const days = Array.from({ length: 7 }).map((_, i) => {
      const dateKey = format(addDays(start, i), "yyyy-MM-dd");
      const saved = entryMap.get(dateKey);
      const att = attMap.get(dateKey);
      return {
        dateKey,
        breakMinutes: saved?.breakMinutes ?? att?.breakMinutes ?? 30,
        workingHours: saved?.workingHours ?? att?.workingHours ?? 0,
        overtimeHours: saved?.overtimeHours ?? att?.overtimeHours ?? 0,
        taskSummary: saved?.taskSummary ?? "",
      };
    });
    setEntries(days);
  }, [weekStart, data]);

  const saveTimesheet = async (submit: boolean) => {
    setSavingTs(true);
    try {
      const res = await fetch("/api/timesheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weekStartDate: weekStart,
          entries,
          submit,
        }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Failed to save timesheet");
      else {
        toast.success(submit ? "Timesheet submitted for approval" : "Draft saved");
        load();
      }
    } finally {
      setSavingTs(false);
    }
  };

  const reviewTimesheet = async (id: string, status: "APPROVED" | "REJECTED") => {
    const res = await fetch(`/api/timesheets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success(`Timesheet ${status.toLowerCase()}`);
      load();
    }
  };

  const taskRows = (data?.taskTimesheets || []).filter((t: any) => {
    if (timingFilter === "all") return true;
    return t.timingStatus === timingFilter;
  });

  const acceptedCount = (data?.taskTimesheets || []).filter((t: any) => t.acceptedAt).length;
  const onTimeCount = (data?.taskTimesheets || []).filter((t: any) => t.timingStatus === "ontime").length;
  const upcomingCount = (data?.taskTimesheets || []).filter((t: any) => t.timingStatus === "upcoming").length;
  const overdueCount = (data?.taskTimesheets || []).filter((t: any) => t.timingStatus === "overdue").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Timesheet Management</h1>
        <p className="text-sm text-muted-foreground">
          Task delivery countdowns &amp; attendance-linked working-hours timesheets
        </p>
      </div>

      <Tabs defaultValue="task-deadlines">
        <TabsList>
          <TabsTrigger value="task-deadlines">Task Deadline Timesheet</TabsTrigger>
          <TabsTrigger value="work-hours">Working-Hours Timesheet</TabsTrigger>
          {isReviewer && (
            <TabsTrigger value="approvals">
              Manager Approvals ({(data?.workingTimesheets || []).length})
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="task-deadlines" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <DashboardCard title="Accepted Tasks" value={acceptedCount} icon={CheckCircle2} tone="primary" />
            <DashboardCard title="On-Time Tasks" value={onTimeCount} icon={Clock} tone="success" />
            <DashboardCard title="Upcoming (<24h)" value={upcomingCount} icon={Timer} tone="warning" />
            <DashboardCard title="Overdue Tasks" value={overdueCount} icon={AlertTriangle} tone="danger" />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle>Task Deadlines &amp; Countdowns</CardTitle>
              <FilterDropdown
                value={timingFilter}
                onChange={setTimingFilter}
                className="w-44"
                options={[
                  { label: "All Tasks", value: "all" },
                  { label: "On-Time", value: "ontime" },
                  { label: "Upcoming (<24h)", value: "upcoming" },
                  { label: "Overdue", value: "overdue" },
                ]}
              />
            </CardHeader>
            <CardContent>
              <DataTable
                loading={loading}
                data={taskRows}
                columns={[
                  {
                    key: "title",
                    header: "Task",
                    render: (t) => (
                      <div>
                        <span className="font-mono text-xs text-muted-foreground mr-1.5">
                          {t.taskCode}
                        </span>
                        <span className="font-medium">{t.title}</span>
                      </div>
                    ),
                  },
                  {
                    key: "accepted",
                    header: "Accepted Time",
                    render: (t) =>
                      t.acceptedAt ? new Date(t.acceptedAt).toLocaleString() : "Not accepted",
                  },
                  {
                    key: "delivery",
                    header: "Delivery Deadline",
                    render: (t) => new Date(t.deliveryDeadline).toLocaleString(),
                  },
                  { key: "duration", header: "Duration", render: (t) => t.duration },
                  {
                    key: "remaining",
                    header: "Time Remaining",
                    render: (t) => {
                      const rem = calculateRemainingTime(
                        new Date(t.deliveryDeadline),
                        t.status,
                        nowTick
                      );
                      const color =
                        rem.tone === "danger"
                          ? "text-destructive font-semibold"
                          : rem.tone === "warning"
                            ? "text-amber-600 font-semibold"
                            : "text-emerald-600 font-medium";
                      return <span className={color}>{rem.text}</span>;
                    },
                  },
                  { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
                  { key: "progress", header: "Progress", render: (t) => `${t.progress}%` },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="work-hours" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Weekly Working-Hours Timesheet</CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  Auto-populated from attendance check-in/check-out records
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs">Week Starting (Mon)</Label>
                <Input
                  type="date"
                  value={weekStart}
                  onChange={(e) => setWeekStart(e.target.value)}
                  className="w-40"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50 text-left">
                      <th className="p-2.5">Date</th>
                      <th className="p-2.5">Break (min)</th>
                      <th className="p-2.5">Working Hours</th>
                      <th className="p-2.5">Overtime</th>
                      <th className="p-2.5">Work Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((row, idx) => (
                      <tr key={row.dateKey} className="border-b">
                        <td className="p-2.5 font-mono text-xs">{row.dateKey}</td>
                        <td className="p-2.5">
                          <Input
                            type="number"
                            min={0}
                            className="w-24"
                            value={row.breakMinutes}
                            onChange={(e) => {
                              const next = [...entries];
                              next[idx] = { ...row, breakMinutes: Number(e.target.value) };
                              setEntries(next);
                            }}
                          />
                        </td>
                        <td className="p-2.5">
                          <Input
                            type="number"
                            step="0.25"
                            min={0}
                            max={24}
                            className="w-24"
                            value={row.workingHours}
                            onChange={(e) => {
                              const next = [...entries];
                              next[idx] = { ...row, workingHours: Number(e.target.value) };
                              setEntries(next);
                            }}
                          />
                        </td>
                        <td className="p-2.5">
                          <Input
                            type="number"
                            step="0.25"
                            min={0}
                            max={16}
                            className="w-24"
                            value={row.overtimeHours}
                            onChange={(e) => {
                              const next = [...entries];
                              next[idx] = { ...row, overtimeHours: Number(e.target.value) };
                              setEntries(next);
                            }}
                          />
                        </td>
                        <td className="p-2.5">
                          <Input
                            value={row.taskSummary}
                            placeholder="Tasks worked on..."
                            onChange={(e) => {
                              const next = [...entries];
                              next[idx] = { ...row, taskSummary: e.target.value };
                              setEntries(next);
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="text-sm">
                  Total:{" "}
                  <strong>
                    {entries.reduce((s, e) => s + e.workingHours, 0).toFixed(2)} hrs
                  </strong>{" "}
                  · Overtime:{" "}
                  <strong>
                    {entries.reduce((s, e) => s + e.overtimeHours, 0).toFixed(2)} hrs
                  </strong>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={savingTs}
                    onClick={() => saveTimesheet(false)}
                  >
                    Save Draft
                  </Button>
                  <Button disabled={savingTs} onClick={() => saveTimesheet(true)}>
                    Submit for Approval
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {isReviewer && (
          <TabsContent value="approvals">
            <Card>
              <CardHeader>
                <CardTitle>Submitted Weekly Timesheets</CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data?.workingTimesheets || []}
                  columns={[
                    { key: "emp", header: "Employee", render: (w) => w.employee?.fullName || "-" },
                    { key: "week", header: "Week", render: (w) => `${w.weekStartDate} → ${w.weekEndDate}` },
                    { key: "hours", header: "Total Hours", render: (w) => `${w.totalHours}h` },
                    { key: "ot", header: "Overtime", render: (w) => `${w.overtimeHours}h` },
                    { key: "status", header: "Status", render: (w) => <StatusBadge status={w.status} /> },
                    {
                      key: "act",
                      header: "Action",
                      render: (w) =>
                        w.status === "SUBMITTED" ? (
                          <div className="flex gap-1">
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() => reviewTimesheet(w.id, "APPROVED")}
                            >
                              <Check className="h-4 w-4 text-emerald-600" />
                            </Button>
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() => reviewTimesheet(w.id, "REJECTED")}
                            >
                              <X className="h-4 w-4 text-destructive" />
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
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
