"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { DataTable, LoadingSkeleton } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function EmployeeProfileView({
  employeeId,
  isSelf = false,
  isAdmin = false,
}: {
  employeeId: string;
  isSelf?: boolean;
  isAdmin?: boolean;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
        setPhone(d.employee?.phone || "");
        setAddress(d.employee?.address || "");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [employeeId]);

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, address }),
      });
      if (!res.ok) {
        toast.error("Failed to update contact details");
      } else {
        toast.success("Profile updated");
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={8} />;
  if (!data?.employee) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Employee profile not found or access denied.
        </CardContent>
      </Card>
    );
  }

  const emp = data.employee;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isSelf && (
            <Button variant="outline" size="icon" asChild>
              <Link href="/admin/employees">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {emp.fullName}{" "}
              <span className="text-sm font-mono text-muted-foreground">
                ({emp.employeeCode})
              </span>
            </h1>
            <p className="text-sm text-muted-foreground">
              {emp.designation} · {emp.department?.name}
            </p>
          </div>
        </div>
        <StatusBadge status={emp.status} />
      </div>

      <Tabs defaultValue="personal">
        <TabsList>
          <TabsTrigger value="personal">Personal Details</TabsTrigger>
          <TabsTrigger value="employment">Employment Details</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="salary">Salary</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="activity">Activity History</TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <Card>
            <CardHeader>
              <CardTitle>Personal &amp; Contact Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p className="font-medium">{emp.email}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Gender</p>
                  <p className="font-medium">{emp.gender || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Date of Birth</p>
                  <p className="font-medium">
                    {emp.dateOfBirth ? new Date(emp.dateOfBirth).toLocaleDateString() : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Emergency Contact</p>
                  <p className="font-medium">
                    {emp.emergencyContactName
                      ? `${emp.emergencyContactName} (${emp.emergencyContactRelation || "Contact"}) · ${emp.emergencyContactPhone || ""}`
                      : "—"}
                  </p>
                </div>
              </div>

              {(isSelf || isAdmin) && (
                <form onSubmit={handleSaveContact} className="border-t pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Phone</Label>
                    <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Address</Label>
                    <Input value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? "Saving..." : "Update Contact Details"}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="employment">
          <Card>
            <CardHeader>
              <CardTitle>Employment &amp; Account Details</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Employee ID</p>
                <p className="font-mono font-medium">{emp.employeeCode}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Department</p>
                <p className="font-medium">{emp.department?.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Designation</p>
                <p className="font-medium">{emp.designation}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Reporting Manager</p>
                <p className="font-medium">{emp.reportingManager?.fullName || "None"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Employment Type</p>
                <p className="font-medium">{emp.employmentType.replace("_", " ")}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Joining Date</p>
                <p className="font-medium">{new Date(emp.joiningDate).toLocaleDateString()}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Login Username</p>
                <p className="font-medium">{emp.user?.username || "Not provisioned"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Account Role</p>
                <p className="font-medium">{emp.user?.roleCode || "—"}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardHeader>
              <CardTitle>Recent Attendance Logs</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={emp.attendances || []}
                columns={[
                  { key: "date", header: "Date", render: (a) => a.dateKey },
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
                  { key: "hrs", header: "Hours", render: (a) => `${a.workingHours}h` },
                  { key: "ot", header: "Overtime", render: (a) => `${a.overtimeHours}h` },
                  { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tasks">
          <Card>
            <CardHeader>
              <CardTitle>Assigned Tasks</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={emp.assignedTasks || []}
                columns={[
                  { key: "code", header: "Code", render: (t) => t.taskCode },
                  { key: "title", header: "Title", render: (t) => t.title },
                  { key: "priority", header: "Priority", render: (t) => <StatusBadge status={t.priority} /> },
                  { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
                  { key: "progress", header: "Progress", render: (t) => `${t.progress}%` },
                  {
                    key: "due",
                    header: "Deadline",
                    render: (t) => new Date(t.deliveryDeadline).toLocaleDateString(),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="salary">
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Compensation &amp; Bank Details</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Base Monthly Salary</p>
                  <p className="text-lg font-bold">{formatCurrency(emp.monthlySalary || 0)}</p>
                </div>
                {isAdmin && (
                  <>
                    <div>
                      <p className="text-xs text-muted-foreground">Bank Name</p>
                      <p className="font-medium">{emp.bankName || "Not set"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Account Number</p>
                      <p className="font-mono font-medium">{emp.bankAccountNumber || "Not set"}</p>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Payslip History</CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={emp.payslips || []}
                  columns={[
                    {
                      key: "period",
                      header: "Period",
                      render: (p) => `${String(p.month).padStart(2, "0")}/${p.year}`,
                    },
                    { key: "base", header: "Base", render: (p) => formatCurrency(p.baseSalary) },
                    { key: "ot", header: "Overtime", render: (p) => formatCurrency(p.overtimePay) },
                    {
                      key: "ded",
                      header: "Deductions",
                      render: (p) =>
                        formatCurrency(p.latePenalty + p.halfDayDeduction + p.unpaidLeaveDeduction),
                    },
                    { key: "net", header: "Net Pay", render: (p) => <strong>{formatCurrency(p.netSalary)}</strong> },
                    {
                      key: "pdf",
                      header: "Payslip",
                      render: (p) => (
                        <Button variant="outline" size="sm" asChild>
                          <a href={`/api/payroll/payslips/${p.id}/pdf`}>
                            <Download className="h-3.5 w-3.5" /> PDF
                          </a>
                        </Button>
                      ),
                    },
                  ]}
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardHeader>
              <CardTitle>Employee Documents</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={emp.documents || []}
                columns={[
                  { key: "name", header: "File", render: (d) => d.originalName },
                  { key: "cat", header: "Category", render: (d) => d.category },
                  { key: "size", header: "Size", render: (d) => `${(d.fileSizeBytes / 1024).toFixed(1)} KB` },
                  {
                    key: "dl",
                    header: "Download",
                    render: (d) => (
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/api/documents/${d.id}/download`}>
                          <Download className="h-3.5 w-3.5" /> Download
                        </a>
                      </Button>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            <CardHeader>
              <CardTitle>Activity &amp; Audit History</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={data.activityLogs || []}
                columns={[
                  { key: "action", header: "Action", render: (l) => l.action.replace(/_/g, " ") },
                  { key: "entity", header: "Entity", render: (l) => l.entityType },
                  { key: "date", header: "Timestamp", render: (l) => new Date(l.createdAt).toLocaleString() },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
