"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Eye, Pencil, Archive } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  DataTable,
  FilterDropdown,
  FormModal,
  SearchBar,
} from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function ClientsWorkspace() {
  const [clients, setClients] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    companyName: "",
    email: "",
    phone: "",
    address: "",
    serviceDetails: "",
    assignedEmployeeId: "",
    status: "ACTIVE",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/clients?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setClients((await res.json()).clients || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    load();
    fetch("/api/employees?pageSize=100")
      .then((r) => (r.ok ? r.json() : { employees: [] }))
      .then((d) => setEmployees(d.employees || []));
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: "",
      companyName: "",
      email: "",
      phone: "",
      address: "",
      serviceDetails: "",
      assignedEmployeeId: "",
      status: "ACTIVE",
      notes: "",
    });
    setModalOpen(true);
  };

  const openEdit = (c: any) => {
    setEditing(c);
    setForm({
      name: c.name,
      companyName: c.companyName,
      email: c.email,
      phone: c.phone,
      address: c.address || "",
      serviceDetails: c.serviceDetails || "",
      assignedEmployeeId: c.assignedEmployeeId || "",
      status: c.status,
      notes: c.notes || "",
    });
    setModalOpen(true);
  };

  const openDetails = async (id: string) => {
    const res = await fetch(`/api/clients/${id}`);
    if (res.ok) setDetail(await res.json());
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/clients/${editing.id}` : "/api/clients";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          assignedEmployeeId: form.assignedEmployeeId || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Failed to save client");
      else {
        toast.success(editing ? "Client updated" : "Client added");
        setModalOpen(false);
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  const archiveClient = async (id: string) => {
    const res = await fetch(`/api/clients/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Client archived");
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Client Management</h1>
          <p className="text-sm text-muted-foreground">
            Manage enterprise clients, assigned account managers, revenue &amp; pending balances
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add Client
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Clients ({clients.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 mb-5">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search client, company, email..."
              className="w-72"
            />
            <FilterDropdown
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-44"
              options={[
                { label: "All Statuses", value: "" },
                { label: "Active", value: "ACTIVE" },
                { label: "Inactive", value: "INACTIVE" },
                { label: "Archived", value: "ARCHIVED" },
              ]}
            />
          </div>

          <DataTable
            loading={loading}
            data={clients}
            columns={[
              { key: "code", header: "Code", render: (c) => <span className="font-mono text-xs">{c.clientCode}</span> },
              {
                key: "company",
                header: "Client & Company",
                render: (c) => (
                  <div>
                    <p className="font-medium">{c.companyName}</p>
                    <p className="text-xs text-muted-foreground">{c.name} · {c.email}</p>
                  </div>
                ),
              },
              { key: "owner", header: "Account Manager", render: (c) => c.assignedEmployee?.fullName || "Unassigned" },
              { key: "orders", header: "Orders", render: (c) => c.ordersCount },
              { key: "rev", header: "Revenue", render: (c) => formatCurrency(c.totalRevenue || 0) },
              {
                key: "pending",
                header: "Pending",
                render: (c) => (
                  <span className={c.pendingAmount > 0 ? "text-amber-600 font-semibold" : "text-emerald-600"}>
                    {formatCurrency(c.pendingAmount || 0)}
                  </span>
                ),
              },
              { key: "status", header: "Status", render: (c) => <StatusBadge status={c.status} /> },
              {
                key: "act",
                header: "Actions",
                render: (c) => (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openDetails(c.id)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => openEdit(c)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {c.status !== "ARCHIVED" && (
                      <Button variant="ghost" size="icon" onClick={() => archiveClient(c.id)}>
                        <Archive className="h-4 w-4 text-destructive" />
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
        title={editing ? `Edit Client (${editing.clientCode})` : "Add New Client"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Contact Name *</Label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Company Name *</Label>
              <Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Email *</Label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Phone *</Label>
              <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Assigned Employee</Label>
              <Select
                value={form.assignedEmployeeId}
                onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Service Details</Label>
            <Input value={form.serviceDetails} onChange={(e) => setForm({ ...form, serviceDetails: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Address</Label>
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Client"}</Button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={Boolean(detail)}
        onOpenChange={(o) => !o && setDetail(null)}
        title={detail?.client ? `${detail.client.companyName} (${detail.client.clientCode})` : "Client"}
      >
        {detail?.client && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div><p className="text-xs text-muted-foreground">Contact</p><p className="font-medium">{detail.client.name}</p></div>
              <div><p className="text-xs text-muted-foreground">Phone</p><p className="font-medium">{detail.client.phone}</p></div>
              <div><p className="text-xs text-muted-foreground">Email</p><p className="font-medium">{detail.client.email}</p></div>
              <div><p className="text-xs text-muted-foreground">Service</p><p className="font-medium">{detail.client.serviceDetails || "—"}</p></div>
            </div>
            <div className="border-t pt-3">
              <p className="font-semibold mb-2">Orders ({detail.client.orders?.length || 0})</p>
              {(detail.client.orders || []).map((o: any) => (
                <div key={o.id} className="flex justify-between border rounded p-2 mb-1.5 text-xs">
                  <span>{o.orderCode} · {o.title}</span>
                  <span>{formatCurrency(o.orderValue)} · {o.status}</span>
                </div>
              ))}
            </div>
            <div className="border-t pt-3">
              <p className="font-semibold mb-2">Activity History</p>
              {(detail.activityLogs || []).map((a: any) => (
                <div key={a.id} className="text-xs text-muted-foreground">
                  {a.action} · {new Date(a.createdAt).toLocaleString()}
                </div>
              ))}
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}
