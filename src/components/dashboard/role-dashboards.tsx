"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  CalendarCheck,
  UserX,
  AlarmClock,
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  PhoneCall,
  PhoneIncoming,
  BellRing,
  Target,
  ShoppingBag,
  CreditCard,
  LifeBuoy,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { ChartCard, LoadingSkeleton } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function ManagerDashboardView() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  if (loading && !data) return <LoadingSkeleton rows={6} />;
  if (!data) return null;
  const k = data.kpis;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manager Dashboard</h1>
          <p className="text-sm text-muted-foreground">Team attendance, task progress &amp; performance</p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <DashboardCard title="Team Members" value={k.totalTeamMembers} icon={Users} tone="primary" />
        <DashboardCard title="Present Today" value={k.presentToday} icon={CalendarCheck} tone="success" />
        <DashboardCard title="Absent Today" value={k.absentToday} icon={UserX} tone="danger" />
        <DashboardCard title="Late Arrivals" value={k.lateToday} icon={AlarmClock} tone="warning" />
        <DashboardCard title="Team Performance" value={`${k.teamPerformance}%`} icon={TrendingUp} tone="info" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard title="Assigned Tasks" value={k.assignedTasks} icon={CheckSquare} tone="primary" />
        <DashboardCard title="Completed Tasks" value={k.completedTasks} icon={CheckCircle2} tone="success" />
        <DashboardCard title="Pending Tasks" value={k.pendingTasks} icon={Clock} tone="warning" />
        <DashboardCard title="Overdue Tasks" value={k.overdueTasks} icon={AlertTriangle} tone="danger" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Team Task Progress &amp; Deadlines</CardTitle>
            <Link href="/manager/tasks" className="text-xs text-primary hover:underline">Manage Tasks</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data.teamTasks || []).slice(0, 8).map((t: any) => (
              <div key={t.id} className="rounded-lg border p-3 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{t.taskCode} · {t.title}</span>
                  <StatusBadge status={t.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t.assignedTo?.fullName}</span>
                  <span>Due {new Date(t.deliveryDeadline).toLocaleDateString()}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${t.progress}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Team Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(data.recentLogs || []).map((log: any) => (
              <div key={log.id} className="flex items-center justify-between border-b pb-2 last:border-0 text-xs">
                <span>
                  <strong>{log.user?.fullName || "System"}</strong> —{" "}
                  {log.action.replace(/_/g, " ").toLowerCase()}
                </span>
                <span className="text-muted-foreground">{new Date(log.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function EmployeeDashboardView() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCheckIn = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/attendance/check-in", { method: "POST" });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Check-in failed");
      else {
        toast.success("Checked in successfully");
        load();
      }
    } finally {
      setChecking(false);
    }
  };

  const handleCheckOut = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/attendance/check-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ breakMinutes: 30 }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Check-out failed");
      else {
        toast.success("Checked out successfully");
        load();
      }
    } finally {
      setChecking(false);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={6} />;
  if (!data) return null;
  const k = data.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome, {data.employee?.fullName || "Employee"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.employee?.designation} · {data.employee?.department?.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!k.checkInTime && (
            <Button onClick={handleCheckIn} disabled={checking}>
              <CalendarCheck className="h-4 w-4" /> Check In Now
            </Button>
          )}
          {k.checkInTime && !k.checkOutTime && (
            <Button variant="secondary" onClick={handleCheckOut} disabled={checking}>
              <Clock className="h-4 w-4" /> Check Out Now
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <DashboardCard title="Today's Status" value={String(k.todayStatus).replace(/_/g, " ")} icon={CalendarCheck} tone="primary" />
        <DashboardCard
          title="Check-in Time"
          value={k.checkInTime ? new Date(k.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "--"}
          icon={Clock}
          tone="success"
        />
        <DashboardCard
          title="Check-out Time"
          value={k.checkOutTime ? new Date(k.checkOutTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "--"}
          icon={Clock}
          tone="info"
        />
        <DashboardCard title="Working Hours" value={`${k.workingHours || 0} hrs`} icon={TrendingUp} tone="primary" />
        <DashboardCard title="Attendance %" value={`${k.attendancePercentage || 0}%`} icon={CalendarCheck} tone="success" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard title="My Total Tasks" value={k.totalTasks || 0} icon={CheckSquare} tone="primary" />
        <DashboardCard title="Completed Tasks" value={k.completedTasks || 0} icon={CheckCircle2} tone="success" />
        <DashboardCard title="Pending Tasks" value={k.pendingTasks || 0} icon={Clock} tone="warning" />
        <DashboardCard title="Overdue Tasks" value={k.overdueTasks || 0} icon={AlertTriangle} tone="danger" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>My Recent Tasks &amp; Deadlines</CardTitle>
            <Link href="/employee/tasks" className="text-xs text-primary hover:underline">Open Tasks</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data.tasks || []).slice(0, 6).map((t: any) => (
              <div key={t.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                <div>
                  <p className="font-medium">{t.taskCode} · {t.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Deadline: {new Date(t.deliveryDeadline).toLocaleString()} · {t.progress}%
                  </p>
                </div>
                <StatusBadge status={t.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal &amp; Salary Summary</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Employee ID</p>
                <p className="font-medium">{data.employee?.employeeCode}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Manager</p>
                <p className="font-medium">{data.employee?.reportingManager?.fullName || "N/A"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Monthly Base Salary</p>
                <p className="font-medium">{formatCurrency(data.employee?.monthlySalary || 0)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Latest Net Payslip</p>
                <p className="font-medium">
                  {data.latestPayslip ? formatCurrency(data.latestPayslip.netSalary) : "Not generated"}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Notifications</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(data.notifications || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No notifications.</p>
              ) : (
                data.notifications.map((n: any) => (
                  <div key={n.id} className="rounded-lg border p-2.5 text-xs">
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-muted-foreground">{n.message}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function TelemarketingDashboardView() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) return <LoadingSkeleton rows={6} />;
  if (!data) return null;
  const k = data.kpis;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Telemarketing Dashboard</h1>
          <p className="text-sm text-muted-foreground">Live lead pipeline, call tracking &amp; conversion metrics</p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard title="Total Calls Today" value={k.totalCallsToday} icon={PhoneCall} tone="primary" />
        <DashboardCard title="Connected Calls" value={k.connectedCalls} icon={PhoneIncoming} tone="info" />
        <DashboardCard title="Follow-ups" value={k.followUps} icon={Clock} tone="warning" />
        <DashboardCard title="Interested Leads" value={k.interestedLeads} icon={TrendingUp} tone="success" />
        <DashboardCard title="Converted Leads" value={k.convertedLeads} icon={CheckCircle2} tone="success" />
        <DashboardCard title="Conversion Rate" value={`${k.conversionRate}%`} icon={Target} tone="primary" />
        <DashboardCard title="Pending Reminders" value={k.pendingReminders} icon={BellRing} tone="warning" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Leads by Pipeline Stage">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.leadsByStatus || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="status" fontSize={10} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Leads" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Call Logs</CardTitle>
            <Link href="/telemarketing/call-status" className="text-xs text-primary hover:underline">Open Board</Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(data.recentCalls || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No calls logged yet.</p>
            ) : (
              data.recentCalls.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <div>
                    <p className="font-medium">{c.lead?.customerName} ({c.lead?.company})</p>
                    <p className="text-xs text-muted-foreground">
                      {c.durationMinutes} min · {new Date(c.calledAt).toLocaleString()}
                    </p>
                  </div>
                  <StatusBadge status={c.outcome} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function CustomerDashboardView() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading && !data) return <LoadingSkeleton rows={6} />;
  if (!data) return null;
  const k = data.kpis;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Customer Portal</h1>
        <p className="text-sm text-muted-foreground">
          {data.client?.companyName || "Account Overview"} · Account Manager:{" "}
          {data.client?.assignedEmployee?.fullName || "Support Team"}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard title="Active Orders" value={k.activeOrders || 0} icon={ShoppingBag} tone="primary" />
        <DashboardCard title="Completed Orders" value={k.completedOrders || 0} icon={CheckCircle2} tone="success" />
        <DashboardCard title="Pending Payments" value={formatCurrency(k.pendingPayments || 0)} icon={CreditCard} tone="warning" />
        <DashboardCard title="Open Support Tickets" value={k.openTickets || 0} icon={LifeBuoy} tone="info" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>My Orders &amp; Services</CardTitle>
            <Link href="/customer/billing" className="text-xs text-primary hover:underline">Billing</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data.orders || []).map((o: any) => (
              <div key={o.id} className="rounded-lg border p-3 text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{o.orderCode} · {o.title}</span>
                  <StatusBadge status={o.status} />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Value: {formatCurrency(o.orderValue)}</span>
                  <span>Delivery: {new Date(o.deliveryDate).toLocaleDateString()}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${o.progress}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Support Tickets</CardTitle>
            <Link href="/customer/support" className="text-xs text-primary hover:underline">Open Support</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data.tickets || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No support tickets.</p>
            ) : (
              data.tickets.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-medium">{t.ticketCode} · {t.subject}</p>
                    <p className="text-xs text-muted-foreground">Updated {new Date(t.updatedAt).toLocaleString()}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
