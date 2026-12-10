"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarCheck,
  Clock,
  UserCheck,
  UserX,
  AlarmClock,
  Plus,
  Check,
  X,
  RefreshCw,
  FileSpreadsheet,
  PencilLine,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { DataTable, FilterDropdown, FormModal } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

export function AttendanceWorkspace({
  mode,
}: {
  mode: "admin" | "manager" | "employee";
}) {
  const [data, setData] = useState<any>(null);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [sheetsStatus, setSheetsStatus] = useState<any>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [loading, setLoading] = useState(true);
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [rosterFilter, setRosterFilter] = useState("ALL");
  const [breakMinutes, setBreakMinutes] = useState("30");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [correctForm, setCorrectForm] = useState({
    employeeId: "",
    employeeName: "",
    dateKey: new Date().toISOString().slice(0, 10),
    status: "PRESENT",
    checkInTime: "",
    checkOutTime: "",
    breakMinutes: "30",
    halfDayApproved: true,
    correctionReason: "",
    notes: "",
  });
  const [leaveForm, setLeaveForm] = useState({
    leaveType: "CASUAL",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    daysCount: "1",
    reason: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Promise<Response>[] = [
        fetch(`/api/attendance?month=${monthFilter}`, { cache: "no-store" }),
        fetch("/api/attendance/leaves", { cache: "no-store" }),
      ];
      if (mode !== "employee") {
        requests.push(fetch("/api/integrations/google-sheets", { cache: "no-store" }));
      }
      const [attRes, lvRes, sheetsRes] = await Promise.all(requests);
      if (attRes?.ok) setData(await attRes.json());
      if (lvRes?.ok) setLeaves((await lvRes.json()).leaves || []);
      if (sheetsRes?.ok) setSheetsStatus(await sheetsRes.json());
    } finally {
      setLoading(false);
    }
  }, [monthFilter, mode]);

  useEffect(() => {
    load();
  }, [load]);

  const syncGoogleSheetsNow = async () => {
    setSyncingSheets(true);
    try {
      const res = await fetch("/api/integrations/google-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_all", month: monthFilter }),
      });
      const d = await res.json();
      if (d.status === "SUCCESS") {
        toast.success("Attendance synchronized to Google Sheets");
      } else if (d.status === "SKIPPED") {
        toast.info(d.error || "Google Sheets credentials not configured yet");
      } else {
        toast.error(d.error || "Google Sheets sync failed");
      }
      load();
    } finally {
      setSyncingSheets(false);
    }
  };

  const openCorrection = (
    employeeId: string,
    employeeName: string,
    dateKey: string,
    record?: any
  ) => {
    const toLocalInput = (iso?: string | null) => {
      if (!iso) return "";
      const dt = new Date(iso);
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    };
    setCorrectForm({
      employeeId,
      employeeName,
      dateKey,
      status: record?.status || "PRESENT",
      checkInTime: toLocalInput(record?.checkInTime),
      checkOutTime: toLocalInput(record?.checkOutTime),
      breakMinutes: String(record?.breakMinutes ?? 30),
      halfDayApproved: Boolean(record?.halfDayApproved ?? true),
      correctionReason: record?.correctionReason || "",
      notes: record?.notes || "",
    });
    setCorrectOpen(true);
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/attendance/correct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        employeeId: correctForm.employeeId,
        dateKey: correctForm.dateKey,
        status: correctForm.status,
        checkInTime: correctForm.checkInTime
          ? new Date(correctForm.checkInTime).toISOString()
          : null,
        checkOutTime: correctForm.checkOutTime
          ? new Date(correctForm.checkOutTime).toISOString()
          : null,
        breakMinutes: Number(correctForm.breakMinutes) || 0,
        halfDayApproved: correctForm.halfDayApproved,
        isFinalized: true,
        correctionReason: correctForm.correctionReason,
        notes: correctForm.notes || undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Attendance correction failed");
    } else {
      toast.success("Attendance record corrected & logged");
      setCorrectOpen(false);
      load();
    }
  };

  const checkIn = async (employeeId?: string) => {
    const res = await fetch("/api/attendance/check-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(employeeId ? { employeeId } : {}),
    });
    const d = await res.json();
    if (!res.ok) toast.error(d.error || "Check-in failed");
    else {
      toast.success(`Checked in (${d.attendance.status})`);
      load();
    }
  };

  const checkOut = async () => {
    const res = await fetch("/api/attendance/check-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ breakMinutes: Number(breakMinutes) || 0 }),
    });
    const d = await res.json();
    if (!res.ok) toast.error(d.error || "Check-out failed");
    else {
      toast.success(`Checked out (${d.attendance.workingHours} hrs logged)`);
      load();
    }
  };

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/attendance/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...leaveForm,
        daysCount: Number(leaveForm.daysCount),
      }),
    });
    const d = await res.json();
    if (!res.ok) toast.error(d.error || "Leave request failed");
    else {
      toast.success("Leave request submitted");
      setLeaveOpen(false);
      load();
    }
  };

  const reviewLeave = async (id: string, status: "APPROVED" | "REJECTED") => {
    const res = await fetch("/api/attendance/leaves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      toast.success(`Leave ${status.toLowerCase()}`);
      load();
    }
  };

  const summary = data?.todaySummary || {};
  const roster = (data?.roster || []).filter((r: any) => {
    if (rosterFilter === "ALL") return true;
    if (rosterFilter === "ABSENT") return !r.todayAttendance;
    return r.todayAttendance?.status === rosterFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {mode === "employee" ? "My Attendance" : "Attendance Management"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Timezone: {data?.rule?.timezone || "Asia/Kolkata"} · Start{" "}
            {data?.rule?.officeStartTime || "09:30"} · Grace{" "}
            {data?.rule?.lateArrivalLimit || "09:40"} · Half-day threshold{" "}
            {data?.rule?.halfDayHoursThreshold ?? 4}h
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-40"
          />
          {mode === "admin" && (
            <Button
              size="sm"
              variant="outline"
              onClick={syncGoogleSheetsNow}
              disabled={syncingSheets}
              title={
                sheetsStatus?.lastSuccessfulSyncAt
                  ? `Last synced: ${new Date(sheetsStatus.lastSuccessfulSyncAt).toLocaleString()}`
                  : "Sync attendance & reports to Google Sheets"
              }
            >
              {syncingSheets ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {syncingSheets ? "Syncing..." : "Sync Google Sheets"}
            </Button>
          )}
          {mode === "employee" && (
            <>
              <Button size="sm" onClick={() => checkIn()}>
                <CalendarCheck className="h-4 w-4" /> Check In
              </Button>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={0}
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(e.target.value)}
                  className="w-20"
                  title="Break minutes"
                />
                <Button size="sm" variant="secondary" onClick={checkOut}>
                  <Clock className="h-4 w-4" /> Check Out
                </Button>
              </div>
              <Button size="sm" variant="outline" onClick={() => setLeaveOpen(true)}>
                <Plus className="h-4 w-4" /> Request Leave
              </Button>
            </>
          )}
        </div>
      </div>

      {mode !== "employee" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <DashboardCard title="Present Today" value={summary.presentToday || 0} icon={UserCheck} tone="success" />
          <DashboardCard title="Late Arrivals" value={summary.lateToday || 0} icon={AlarmClock} tone="warning" />
          <DashboardCard title="Absent Today" value={summary.absentToday || 0} icon={UserX} tone="danger" />
          <DashboardCard title="Overtime Today" value={summary.overtimeToday || 0} icon={Clock} tone="info" />
        </div>
      )}

      <Tabs defaultValue={mode === "employee" ? "history" : "today"}>
        <TabsList>
          {mode !== "employee" && <TabsTrigger value="today">Today&apos;s Roster</TabsTrigger>}
          <TabsTrigger value="history">Attendance History</TabsTrigger>
          <TabsTrigger value="leaves">Leave Requests ({leaves.length})</TabsTrigger>
        </TabsList>

        {mode !== "employee" && (
          <TabsContent value="today">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle>Live Attendance Status ({data?.todayKey})</CardTitle>
                <FilterDropdown
                  value={rosterFilter}
                  onChange={setRosterFilter}
                  className="w-44"
                  options={[
                    { label: "All Staff", value: "ALL" },
                    { label: "Present", value: "PRESENT" },
                    { label: "Late", value: "LATE" },
                    { label: "Half Day", value: "HALF_DAY" },
                    { label: "Absent", value: "ABSENT" },
                  ]}
                />
              </CardHeader>
              <CardContent>
                <DataTable
                  loading={loading}
                  data={roster}
                  columns={[
                    { key: "code", header: "ID", render: (r) => <span className="font-mono text-xs">{r.employeeCode}</span> },
                    { key: "name", header: "Employee", render: (r) => <span className="font-medium">{r.fullName}</span> },
                    { key: "dept", header: "Department", render: (r) => r.department?.name || "-" },
                    {
                      key: "in",
                      header: "Check-In",
                      render: (r) =>
                        r.todayAttendance?.checkInTime
                          ? new Date(r.todayAttendance.checkInTime).toLocaleTimeString()
                          : "Not checked in",
                    },
                    {
                      key: "out",
                      header: "Check-Out",
                      render: (r) =>
                        r.todayAttendance?.checkOutTime
                          ? new Date(r.todayAttendance.checkOutTime).toLocaleTimeString()
                          : "—",
                    },
                    {
                      key: "status",
                      header: "Status",
                      render: (r) => (
                        <StatusBadge status={r.todayAttendance?.status || "ABSENT"} />
                      ),
                    },
                    {
                      key: "action",
                      header: "Actions",
                      render: (r) => (
                        <div className="flex items-center gap-2">
                          {!r.todayAttendance && (
                            <Button size="sm" variant="outline" onClick={() => checkIn(r.id)}>
                              Check In
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              openCorrection(
                                r.id,
                                r.fullName,
                                data?.todayKey || new Date().toISOString().slice(0, 10),
                                r.todayAttendance
                              )
                            }
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                            Correct
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Attendance Records ({monthFilter})</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                loading={loading}
                data={data?.records || []}
                columns={[
                  { key: "date", header: "Date", render: (a) => a.dateKey },
                  { key: "emp", header: "Employee", render: (a) => a.employee?.fullName || "-" },
                  {
                    key: "in",
                    header: "Check-in",
                    render: (a) => (a.checkInTime ? new Date(a.checkInTime).toLocaleTimeString() : "—"),
                  },
                  {
                    key: "out",
                    header: "Check-out",
                    render: (a) => (a.checkOutTime ? new Date(a.checkOutTime).toLocaleTimeString() : "—"),
                  },
                  { key: "break", header: "Break", render: (a) => `${a.breakMinutes}m` },
                  { key: "hours", header: "Working Hrs", render: (a) => `${a.workingHours}h` },
                  { key: "late", header: "Late", render: (a) => (a.lateMinutes > 0 ? `${a.lateMinutes}m` : "—") },
                  { key: "ot", header: "Overtime", render: (a) => `${a.overtimeHours}h` },
                  {
                    key: "status",
                    header: "Status",
                    render: (a) => (
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={a.status} />
                        {!a.isFinalized && (
                          <span className="text-[10px] text-amber-600 font-medium">
                            Open
                          </span>
                        )}
                      </div>
                    ),
                  },
                  ...(mode !== "employee"
                    ? [
                        {
                          key: "correct",
                          header: "Correction",
                          render: (a: any) => (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                openCorrection(
                                  a.employeeId,
                                  a.employee?.fullName || "Employee",
                                  a.dateKey,
                                  a
                                )
                              }
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves">
          <Card>
            <CardHeader>
              <CardTitle>Leave Requests</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={leaves}
                columns={[
                  { key: "emp", header: "Employee", render: (l) => l.employee?.fullName || "-" },
                  { key: "type", header: "Type", render: (l) => l.leaveType },
                  { key: "dates", header: "Dates", render: (l) => `${l.startDate.slice(0, 10)} → ${l.endDate.slice(0, 10)}` },
                  { key: "days", header: "Days", render: (l) => l.daysCount },
                  { key: "reason", header: "Reason", render: (l) => l.reason },
                  { key: "status", header: "Status", render: (l) => <StatusBadge status={l.status} /> },
                  {
                    key: "actions",
                    header: "Review",
                    render: (l) =>
                      mode !== "employee" && l.status === "PENDING" ? (
                        <div className="flex gap-1">
                          <Button size="icon" variant="outline" onClick={() => reviewLeave(l.id, "APPROVED")}>
                            <Check className="h-4 w-4 text-emerald-600" />
                          </Button>
                          <Button size="icon" variant="outline" onClick={() => reviewLeave(l.id, "REJECTED")}>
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
      </Tabs>

      <FormModal open={leaveOpen} onOpenChange={setLeaveOpen} title="Request Leave">
        <form onSubmit={submitLeave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Leave Type</Label>
              <Select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
              >
                <option value="CASUAL">Casual Leave</option>
                <option value="SICK">Sick Leave</option>
                <option value="ANNUAL">Annual Leave</option>
                <option value="UNPAID">Unpaid Leave</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Days Count</Label>
              <Input
                type="number"
                step="0.5"
                min="0.5"
                value={leaveForm.daysCount}
                onChange={(e) => setLeaveForm({ ...leaveForm, daysCount: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>End Date</Label>
              <Input
                type="date"
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Reason</Label>
            <Textarea
              required
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLeaveOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Submit Request</Button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={correctOpen}
        onOpenChange={setCorrectOpen}
        title={`Attendance Correction — ${correctForm.employeeName}`}
      >
        <form onSubmit={submitCorrection} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Date</Label>
              <Input
                type="date"
                value={correctForm.dateKey}
                onChange={(e) =>
                  setCorrectForm({ ...correctForm, dateKey: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select
                value={correctForm.status}
                onChange={(e) =>
                  setCorrectForm({ ...correctForm, status: e.target.value })
                }
              >
                <option value="PRESENT">Present</option>
                <option value="LATE">Late</option>
                <option value="HALF_DAY">Half Day</option>
                <option value="ABSENT">Absent</option>
                <option value="LEAVE">Leave</option>
                <option value="HOLIDAY">Holiday</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Check-in Time</Label>
              <Input
                type="datetime-local"
                value={correctForm.checkInTime}
                onChange={(e) =>
                  setCorrectForm({ ...correctForm, checkInTime: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Check-out Time</Label>
              <Input
                type="datetime-local"
                value={correctForm.checkOutTime}
                onChange={(e) =>
                  setCorrectForm({ ...correctForm, checkOutTime: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Break (Minutes)</Label>
              <Input
                type="number"
                min={0}
                max={480}
                value={correctForm.breakMinutes}
                onChange={(e) =>
                  setCorrectForm({ ...correctForm, breakMinutes: e.target.value })
                }
              />
            </div>
            {correctForm.status === "HALF_DAY" && (
              <div className="space-y-1">
                <Label>Half-Day Approval</Label>
                <Select
                  value={correctForm.halfDayApproved ? "true" : "false"}
                  onChange={(e) =>
                    setCorrectForm({
                      ...correctForm,
                      halfDayApproved: e.target.value === "true",
                    })
                  }
                >
                  <option value="true">Approved</option>
                  <option value="false">Pending Approval</option>
                </Select>
              </div>
            )}
          </div>
          <div className="space-y-1">
            <Label>Correction Reason (Logged to Audit Trail)</Label>
            <Textarea
              required
              placeholder="e.g. Forgot to check out at 18:00; approved after shift log review"
              value={correctForm.correctionReason}
              onChange={(e) =>
                setCorrectForm({ ...correctForm, correctionReason: e.target.value })
              }
            />
          </div>
          <div className="space-y-1">
            <Label>Remarks (Optional)</Label>
            <Input
              value={correctForm.notes}
              onChange={(e) =>
                setCorrectForm({ ...correctForm, notes: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCorrectOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save Correction</Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
