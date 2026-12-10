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
  const [loading, setLoading] = useState(true);
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [rosterFilter, setRosterFilter] = useState("ALL");
  const [breakMinutes, setBreakMinutes] = useState("30");
  const [leaveOpen, setLeaveOpen] = useState(false);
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
      const [attRes, lvRes] = await Promise.all([
        fetch(`/api/attendance?month=${monthFilter}`, { cache: "no-store" }),
        fetch("/api/attendance/leaves", { cache: "no-store" }),
      ]);
      if (attRes.ok) setData(await attRes.json());
      if (lvRes.ok) setLeaves((await lvRes.json()).leaves || []);
    } finally {
      setLoading(false);
    }
  }, [monthFilter]);

  useEffect(() => {
    load();
  }, [load]);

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
            {data?.rule?.officeStartTime || "09:00"} · Late limit{" "}
            {data?.rule?.lateArrivalLimit || "09:30"} · Half-day limit{" "}
            {data?.rule?.halfDayLimit || "12:00"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-40"
          />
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
                      render: (r) =>
                        !r.todayAttendance ? (
                          <Button size="sm" variant="outline" onClick={() => checkIn(r.id)}>
                            Mark Present
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {r.todayAttendance.workingHours}h
                          </span>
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
                  { key: "ot", header: "Overtime", render: (a) => `${a.overtimeHours}h` },
                  { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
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
    </div>
  );
}
