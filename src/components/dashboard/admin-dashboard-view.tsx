"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarCheck,
  UserX,
  AlarmClock,
  Briefcase,
  ShoppingBag,
  MessageSquareWarning,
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
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { ChartCard, LoadingSkeleton } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const PIE_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#6366f1", "#ec4899", "#06b6d4"];

interface AdminDashboardData {
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    presentToday: number;
    absentToday: number;
    lateToday: number;
    totalClients: number;
    activeOrders: number;
    pendingFeedback: number;
  };
  charts: {
    departmentDistribution: { name: string; value: number }[];
    taskCompletion: { status: string; count: number }[];
    monthlyAttendance: { month: string; present: number; late: number; halfDay: number }[];
    employeePerformance: { name: string; completed: number; active: number }[];
    monthlyWorkload: { month: string; tasks: number; orders: number; revenue: number }[];
    clientOrderStats: { status: string; count: number }[];
  };
  recentActivities: {
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    user?: { fullName: string } | null;
  }[];
  recentEmployees: {
    id: string;
    employeeCode: string;
    fullName: string;
    designation: string;
    status: string;
    department: { name: string };
  }[];
  upcomingDeadlines: {
    id: string;
    taskCode: string;
    title: string;
    priority: string;
    status: string;
    deliveryDeadline: string;
    assignedTo: { fullName: string };
  }[];
  latestFeedback: {
    id: string;
    customerName: string;
    category: string;
    rating: number;
    status: string;
    description: string;
  }[];
}

export function AdminDashboardView() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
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

  if (loading && !data) return <LoadingSkeleton rows={8} />;
  if (!data) return null;

  const { kpis, charts } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Live organization metrics from PostgreSQL
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardCard title="Total Employees" value={kpis.totalEmployees} icon={Users} tone="primary" />
        <DashboardCard title="Active Employees" value={kpis.activeEmployees} icon={UserCheck} tone="success" />
        <DashboardCard title="Total Tasks" value={kpis.totalTasks} icon={CheckSquare} tone="info" />
        <DashboardCard title="Completed Tasks" value={kpis.completedTasks} icon={CheckCircle2} tone="success" />
        <DashboardCard title="Pending Tasks" value={kpis.pendingTasks} icon={Clock} tone="warning" />
        <DashboardCard title="Overdue Tasks" value={kpis.overdueTasks} icon={AlertTriangle} tone="danger" />
        <DashboardCard title="Present Today" value={kpis.presentToday} icon={CalendarCheck} tone="success" />
        <DashboardCard title="Absent Today" value={kpis.absentToday} icon={UserX} tone="danger" />
        <DashboardCard title="Late Arrivals" value={kpis.lateToday} icon={AlarmClock} tone="warning" />
        <DashboardCard title="Total Clients" value={kpis.totalClients} icon={Briefcase} tone="primary" />
        <DashboardCard title="Active Orders" value={kpis.activeOrders} icon={ShoppingBag} tone="info" />
        <DashboardCard title="Pending Feedback" value={kpis.pendingFeedback} icon={MessageSquareWarning} tone="warning" />
      </div>

      {/* 6 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Monthly Attendance Overview" description="Last 6 months check-in statuses">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyAttendance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="present" name="Present" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="halfDay" name="Half Day" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Employee Performance" description="Completed vs active tasks per employee">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.employeePerformance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="completed" name="Completed" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="active" name="Active" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Task Completion Statistics">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.taskCompletion}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="status" fontSize={12} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Tasks" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Department-wise Employee Distribution">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.departmentDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label
                >
                  {charts.departmentDistribution.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Monthly Workload" description="Tasks & orders volume over 6 months">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyWorkload}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="tasks" name="Tasks" stroke="#2563eb" fill="#2563eb" fillOpacity={0.18} />
                <Area type="monotone" dataKey="orders" name="Orders" stroke="#10b981" fill="#10b981" fillOpacity={0.18} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Client & Order Statistics">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.clientOrderStats}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="status" fontSize={12} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="count" name="Orders" stroke="#6366f1" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Bottom Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Upcoming Task Deadlines</CardTitle>
            <Link href="/admin/tasks" className="text-xs text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.upcomingDeadlines.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending deadlines.</p>
            ) : (
              data.upcomingDeadlines.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border p-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      <span className="text-muted-foreground mr-1.5">{t.taskCode}</span>
                      {t.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Assignee: {t.assignedTo.fullName} · Due{" "}
                      {new Date(t.deliveryDeadline).toLocaleDateString()}
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Employees</CardTitle>
            <Link href="/admin/employees" className="text-xs text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentEmployees.map((emp) => (
              <Link
                key={emp.id}
                href={`/admin/employees/${emp.id}`}
                className="flex items-center justify-between rounded-lg border p-3 text-sm hover:bg-muted/40 transition-colors"
              >
                <div>
                  <p className="font-medium">
                    {emp.fullName}{" "}
                    <span className="text-xs text-muted-foreground">({emp.employeeCode})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {emp.designation} · {emp.department.name}
                  </p>
                </div>
                <StatusBadge status={emp.status} />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Latest Customer Feedback</CardTitle>
            <Link href="/admin/feedback" className="text-xs text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.latestFeedback.length === 0 ? (
              <p className="text-sm text-muted-foreground">No feedback submitted yet.</p>
            ) : (
              data.latestFeedback.map((fb) => (
                <div key={fb.id} className="rounded-lg border p-3 text-sm space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{fb.customerName}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{fb.rating}/5 ★</span>
                      <StatusBadge status={fb.status} />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {fb.description}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent System Activities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.recentActivities.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
            ) : (
              data.recentActivities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between border-b pb-2 last:border-0 text-xs"
                >
                  <div>
                    <span className="font-semibold">{act.user?.fullName || "System"}</span>{" "}
                    <span className="text-muted-foreground">
                      {act.action.replace(/_/g, " ").toLowerCase()} ({act.entityType})
                    </span>
                  </div>
                  <span className="text-muted-foreground">
                    {new Date(act.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
