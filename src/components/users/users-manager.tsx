"use client";

import React, { useEffect, useState } from "react";
import { Plus, Pencil, UserX } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable, FormModal, SearchBar } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export function UsersManager() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    username: "",
    email: "",
    fullName: "",
    password: "",
    roleCode: "EMPLOYEE",
    isActive: true,
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.ok) setUsers((await res.json()).users || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      username: "",
      email: "",
      fullName: "",
      password: "",
      roleCode: "EMPLOYEE",
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u: any) => {
    setEditing(u);
    setForm({
      username: u.username,
      email: u.email,
      fullName: u.fullName,
      password: "",
      roleCode: u.roleCode,
      isActive: u.isActive,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/users/${editing.id}` : "/api/users";
      const method = editing ? "PATCH" : "POST";
      const payload = editing
        ? {
            fullName: form.fullName,
            email: form.email,
            roleCode: form.roleCode,
            isActive: form.isActive,
            ...(form.password ? { password: form.password } : {}),
          }
        : form;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Failed to save user");
        return;
      }
      toast.success(editing ? "User updated" : "User created");
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (u: any) => {
    const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Failed");
      return;
    }
    toast.success("User deactivated");
    load();
  };

  const filtered = users.filter(
    (u) =>
      !search ||
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">User Management</h1>
          <p className="text-sm text-muted-foreground">
            Manage authentication accounts, roles &amp; access control
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Create User
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle>System Accounts ({filtered.length})</CardTitle>
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search username or email..."
            className="w-64"
          />
        </CardHeader>
        <CardContent>
          <DataTable
            loading={loading}
            data={filtered}
            columns={[
              { key: "username", header: "Username", render: (u) => <span className="font-mono text-xs">{u.username}</span> },
              { key: "name", header: "Full Name", render: (u) => <span className="font-medium">{u.fullName}</span> },
              { key: "email", header: "Email", render: (u) => u.email },
              { key: "role", header: "Role", render: (u) => <Badge variant="info">{u.roleCode.replace("_", " ")}</Badge> },
              {
                key: "linked",
                header: "Linked Record",
                render: (u) =>
                  u.employee
                    ? `${u.employee.employeeCode} (${u.employee.designation})`
                    : u.client
                      ? `${u.client.clientCode} (${u.client.companyName})`
                      : "—",
              },
              {
                key: "status",
                header: "Status",
                render: (u) => <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"} />,
              },
              {
                key: "actions",
                header: "Actions",
                render: (u) => (
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {u.isActive && (
                      <Button variant="ghost" size="icon" onClick={() => deactivate(u)}>
                        <UserX className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Edit User (${editing.username})` : "Create User Account"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!editing && (
              <div className="space-y-1">
                <Label>Username *</Label>
                <Input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
              </div>
            )}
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
              <Label>Role *</Label>
              <Select
                value={form.roleCode}
                onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
              >
                <option value="SUPER_ADMIN">Super Admin</option>
                <option value="ADMIN">Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="EMPLOYEE">Employee</option>
                <option value="TELEMARKETING">Telemarketing</option>
                <option value="CUSTOMER">Customer</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>{editing ? "New Password (optional)" : "Password *"}</Label>
              <Input
                type="password"
                required={!editing}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input
                id="userActive"
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              <Label htmlFor="userActive">Account Active</Label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create User"}
            </Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
