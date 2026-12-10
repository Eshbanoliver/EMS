"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Download, Eye, Pencil, UserX, UserCheck, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  ConfirmationDialog,
  DataTable,
  FilterDropdown,
  FormModal,
  Pagination,
  SearchBar,
} from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function EmployeesManager({ canWrite = true }: { canWrite?: boolean }) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [designationFilter, setDesignationFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<any | null>(null);
  const [approvingEmployee, setApprovingEmployee] = useState<any | null>(null);
  const [approvalAction, setApprovalAction] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [approvalForm, setApprovalForm] = useState({
    monthlySalary: "45000",
    joiningDate: new Date().toISOString().slice(0, 10),
    note: "",
  });
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    gender: "Male",
    dateOfBirth: "",
    address: "",
    departmentId: "",
    designation: "",
    reportingManagerId: "",
    joiningDate: new Date().toISOString().slice(0, 10),
    employmentType: "FULL_TIME",
    monthlySalary: "50000",
    bankName: "",
    bankAccountHolder: "",
    bankAccountNumber: "",
    bankRoutingCode: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactRelation: "",
    status: "ACTIVE",
    createLoginAccount: true,
    username: "",
    password: "",
    roleCode: "EMPLOYEE",
  });

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "12",
        ...(search ? { search } : {}),
        ...(deptFilter ? { departmentId: deptFilter } : {}),
        ...(designationFilter ? { designation: designationFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/employees?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
        setTotalPages(data.pagination?.totalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, deptFilter, designationFilter, statusFilter]);

  useEffect(() => {
    fetch("/api/departments")
      .then((r) => (r.ok ? r.json() : { departments: [] }))
      .then((d) => setDepartments(d.departments || []));
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      fullName: "",
      email: "",
      phone: "",
      gender: "Male",
      dateOfBirth: "",
      address: "",
      departmentId: departments[0]?.id || "",
      designation: "",
      reportingManagerId: "",
      joiningDate: new Date().toISOString().slice(0, 10),
      employmentType: "FULL_TIME",
      monthlySalary: "50000",
      bankName: "",
      bankAccountHolder: "",
      bankAccountNumber: "",
      bankRoutingCode: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      status: "ACTIVE",
      createLoginAccount: true,
      username: "",
      password: "",
      roleCode: "EMPLOYEE",
    });
    setModalOpen(true);
  };

  const openEdit = (emp: any) => {
    setEditing(emp);
    setForm({
      fullName: emp.fullName || "",
      email: emp.email || "",
      phone: emp.phone || "",
      gender: emp.gender || "Male",
      dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.slice(0, 10) : "",
      address: emp.address || "",
      departmentId: emp.departmentId || "",
      designation: emp.designation || "",
      reportingManagerId: emp.reportingManagerId || "",
      joiningDate: emp.joiningDate ? emp.joiningDate.slice(0, 10) : "",
      employmentType: emp.employmentType || "FULL_TIME",
      monthlySalary: String(emp.monthlySalary ?? 0),
      bankName: emp.bankName || "",
      bankAccountHolder: emp.bankAccountHolder || "",
      bankAccountNumber: emp.bankAccountNumber || "",
      bankRoutingCode: emp.bankRoutingCode || "",
      emergencyContactName: emp.emergencyContactName || "",
      emergencyContactPhone: emp.emergencyContactPhone || "",
      emergencyContactRelation: emp.emergencyContactRelation || "",
      status: emp.status || "ACTIVE",
      createLoginAccount: false,
      username: "",
      password: "",
      roleCode: "EMPLOYEE",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        ...form,
        monthlySalary: Number(form.monthlySalary),
        reportingManagerId: form.reportingManagerId || null,
        dateOfBirth: form.dateOfBirth || null,
      };
      if (editing) {
        delete payload.createLoginAccount;
        delete payload.username;
        delete payload.password;
        delete payload.roleCode;
      }

      const url = editing ? `/api/employees/${editing.id}` : "/api/employees";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save employee");
        return;
      }
      toast.success(editing ? "Employee updated" : "Employee created");
      setModalOpen(false);
      loadEmployees();
    } finally {
      setSaving(false);
    }
  };

  const openApproval = (emp: any, action: "APPROVE" | "REJECT") => {
    setApprovingEmployee(emp);
    setApprovalAction(action);
    setApprovalForm({
      monthlySalary: String(emp.monthlySalary ?? 45000),
      joiningDate: emp.joiningDate
        ? emp.joiningDate.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      note: "",
    });
  };

  const handleApprovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingEmployee) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${approvingEmployee.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: approvalAction,
          ...(approvalAction === "APPROVE"
            ? {
                monthlySalary: Number(approvalForm.monthlySalary) || 0,
                joiningDate: approvalForm.joiningDate,
              }
            : {}),
          note: approvalForm.note || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Failed to process employee approval");
        return;
      }
      toast.success(
        approvalAction === "APPROVE"
          ? `${approvingEmployee.fullName} approved and synced to Google Sheets`
          : `${approvingEmployee.fullName} declined`
      );
      setApprovingEmployee(null);
      loadEmployees();
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${confirmDeactivate.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Failed to deactivate employee");
        return;
      }
      toast.success("Employee deactivated");
      setConfirmDeactivate(null);
      loadEmployees();
    } finally {
      setSaving(false);
    }
  };

  const detailBasePath = canWrite ? "/admin/employees" : "/manager/staff";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {canWrite ? "Employee Management" : "Team Directory"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage employee profiles, departments, reporting lines &amp; status
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.href = "/api/employees?format=csv";
            }}
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canWrite && (
            <Button size="sm" onClick={openAdd}>
              <Plus className="h-4 w-4" /> Add Employee
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Directory Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name, ID, email..."
            />
            <FilterDropdown
              value={deptFilter}
              onChange={(v) => {
                setDeptFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Departments", value: "" },
                ...departments.map((d) => ({ label: d.name, value: d.id })),
              ]}
            />
            <Input
              value={designationFilter}
              onChange={(e) => {
                setDesignationFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by designation..."
            />
            <FilterDropdown
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { label: "All Statuses", value: "" },
                { label: "Pending Approval", value: "PENDING_APPROVAL" },
                { label: "Active", value: "ACTIVE" },
                { label: "On Leave", value: "ON_LEAVE" },
                { label: "Inactive", value: "INACTIVE" },
                { label: "Rejected", value: "REJECTED" },
                { label: "Terminated", value: "TERMINATED" },
              ]}
            />
          </div>

          <DataTable
            loading={loading}
            data={employees}
            columns={[
              {
                key: "code",
                header: "Employee ID",
                render: (e) => <span className="font-mono text-xs">{e.employeeCode}</span>,
              },
              {
                key: "name",
                header: "Name",
                render: (e) => (
                  <div>
                    <p className="font-medium">{e.fullName}</p>
                    <p className="text-xs text-muted-foreground">{e.email}</p>
                  </div>
                ),
              },
              { key: "dept", header: "Department", render: (e) => e.department?.name || "-" },
              { key: "desig", header: "Designation", render: (e) => e.designation },
              {
                key: "manager",
                header: "Manager",
                render: (e) => e.reportingManager?.fullName || "—",
              },
              {
                key: "salary",
                header: "Monthly Salary",
                render: (e) =>
                  canWrite ? formatCurrency(e.monthlySalary || 0) : "Restricted",
              },
              { key: "status", header: "Status", render: (e) => <StatusBadge status={e.status} /> },
              {
                key: "actions",
                header: "Actions",
                render: (e) => (
                  <div className="flex items-center gap-1">
                    {canWrite && (
                      <Button variant="ghost" size="icon" asChild title="View Profile">
                        <Link href={`${detailBasePath}/${e.id}`}>
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                    {canWrite && (
                      <>
                        {e.status === "PENDING_APPROVAL" && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openApproval(e, "APPROVE")}
                              title="Approve Employee Registration"
                            >
                              <UserCheck className="h-4 w-4 text-emerald-600" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openApproval(e, "REJECT")}
                              title="Decline Registration"
                            >
                              <XCircle className="h-4 w-4 text-destructive" />
                            </Button>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(e)}
                          title="Edit Employee"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {e.status === "ACTIVE" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setConfirmDeactivate(e)}
                            title="Deactivate"
                          >
                            <UserX className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </CardContent>
      </Card>

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Edit Employee (${editing.employeeCode})` : "Add New Employee"}
        description="Employee ID is auto-generated uniquely on creation."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Email *</Label>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Gender</Label>
              <Select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Department *</Label>
              <Select
                required
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Designation *</Label>
              <Input
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Reporting Manager</Label>
              <Select
                value={form.reportingManagerId}
                onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}
              >
                <option value="">None</option>
                {employees
                  .filter((e) => e.id !== editing?.id)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Employment Type</Label>
              <Select
                value={form.employmentType}
                onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
              >
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERN">Intern</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Monthly Salary (INR) *</Label>
              <Input
                type="number"
                min="0"
                required
                value={form.monthlySalary}
                onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Joining Date</Label>
              <Input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Date of Birth</Label>
              <Input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="ACTIVE">Active</option>
                <option value="ON_LEAVE">On Leave</option>
                <option value="INACTIVE">Inactive</option>
                <option value="TERMINATED">Terminated</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label>Address</Label>
            <Input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div className="border-t pt-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
              Bank Details (Restricted to Admin)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                placeholder="Bank Name"
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              />
              <Input
                placeholder="Account Holder Name"
                value={form.bankAccountHolder}
                onChange={(e) => setForm({ ...form, bankAccountHolder: e.target.value })}
              />
              <Input
                placeholder="Account Number"
                value={form.bankAccountNumber}
                onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
              />
              <Input
                placeholder="IFSC / Routing Code"
                value={form.bankRoutingCode}
                onChange={(e) => setForm({ ...form, bankRoutingCode: e.target.value })}
              />
            </div>
          </div>

          <div className="border-t pt-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
              Emergency Contact
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                placeholder="Contact Name"
                value={form.emergencyContactName}
                onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
              />
              <Input
                placeholder="Contact Phone"
                value={form.emergencyContactPhone}
                onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
              />
              <Input
                placeholder="Relation"
                value={form.emergencyContactRelation}
                onChange={(e) => setForm({ ...form, emergencyContactRelation: e.target.value })}
              />
            </div>
          </div>

          {!editing && (
            <div className="border-t pt-3 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.createLoginAccount}
                  onChange={(e) =>
                    setForm({ ...form, createLoginAccount: e.target.checked })
                  }
                />
                Provision Login Account
              </label>
              {form.createLoginAccount && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    placeholder="Username (optional)"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                  <Input
                    type="password"
                    placeholder="Initial Password (min 6)"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                  <Select
                    value={form.roleCode}
                    onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
                  >
                    <option value="EMPLOYEE">Employee</option>
                    <option value="MANAGER">Manager</option>
                    <option value="TELEMARKETING">Telemarketing</option>
                    <option value="ADMIN">Admin</option>
                  </Select>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update Employee" : "Create Employee"}
            </Button>
          </div>
        </form>
      </FormModal>

      <ConfirmationDialog
        open={Boolean(confirmDeactivate)}
        onOpenChange={(o) => !o && setConfirmDeactivate(null)}
        title="Deactivate Employee"
        description={`Deactivate ${confirmDeactivate?.fullName} (${confirmDeactivate?.employeeCode})? Their login access will be disabled while preserving historical records.`}
        confirmLabel="Deactivate"
        onConfirm={handleDeactivate}
        loading={saving}
      />

      <FormModal
        open={Boolean(approvingEmployee)}
        onOpenChange={(o) => !o && setApprovingEmployee(null)}
        title={
          approvalAction === "APPROVE"
            ? `Approve Employee — ${approvingEmployee?.fullName} (${approvingEmployee?.employeeCode})`
            : `Decline Registration — ${approvingEmployee?.fullName}`
        }
      >
        <form onSubmit={handleApprovalSubmit} className="space-y-4">
          {approvingEmployee?.user && (
            <p className="text-xs text-muted-foreground">
              Email Verification Status:{" "}
              <strong>
                {approvingEmployee.user.emailVerifiedAt
                  ? `Verified (${new Date(approvingEmployee.user.emailVerifiedAt).toLocaleString()})`
                  : "Not verified yet"}
              </strong>
            </p>
          )}
          {approvalAction === "APPROVE" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Joining Date (Attendance Start)</Label>
                <Input
                  type="date"
                  required
                  value={approvalForm.joiningDate}
                  onChange={(e) =>
                    setApprovalForm({
                      ...approvalForm,
                      joiningDate: e.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Monthly Salary</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={approvalForm.monthlySalary}
                  onChange={(e) =>
                    setApprovalForm({
                      ...approvalForm,
                      monthlySalary: e.target.value,
                    })
                  }
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <Label>Reason for Declining</Label>
              <Input
                required
                placeholder="Reason shared with applicant"
                value={approvalForm.note}
                onChange={(e) =>
                  setApprovalForm({ ...approvalForm, note: e.target.value })
                }
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setApprovingEmployee(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={approvalAction === "REJECT" ? "destructive" : "default"}
              disabled={saving}
            >
              {saving
                ? "Processing..."
                : approvalAction === "APPROVE"
                ? "Approve & Sync to Sheets"
                : "Decline Registration"}
            </Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
