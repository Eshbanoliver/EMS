"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, CreditCard, Pencil } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataTable, FilterDropdown, FormModal, SearchBar } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function OrdersWorkspace({ canManage = true }: { canManage?: boolean }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [orderModal, setOrderModal] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [payModal, setPayModal] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    clientId: "",
    assignedEmployeeId: "",
    title: "",
    description: "",
    orderValue: "50000",
    deliveryDate: "",
    status: "PENDING",
    progress: "0",
    remarks: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/orders?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setOrders((await res.json()).orders || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    load();
    if (canManage) {
      fetch("/api/clients")
        .then((r) => (r.ok ? r.json() : { clients: [] }))
        .then((d) => setClients(d.clients || []));
      fetch("/api/employees?pageSize=100")
        .then((r) => (r.ok ? r.json() : { employees: [] }))
        .then((d) => setEmployees(d.employees || []));
    }
  }, [load, canManage]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      clientId: clients[0]?.id || "",
      assignedEmployeeId: "",
      title: "",
      description: "",
      orderValue: "50000",
      deliveryDate: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
      status: "PENDING",
      progress: "0",
      remarks: "",
    });
    setOrderModal(true);
  };

  const openEdit = (o: any) => {
    setEditing(o);
    setForm({
      clientId: o.clientId,
      assignedEmployeeId: o.assignedEmployeeId || "",
      title: o.title,
      description: o.description || "",
      orderValue: String(o.orderValue),
      deliveryDate: o.deliveryDate.slice(0, 10),
      status: o.status,
      progress: String(o.progress),
      remarks: o.remarks || "",
    });
    setOrderModal(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/orders/${editing.id}` : "/api/orders";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          orderValue: Number(form.orderValue),
          progress: Number(form.progress),
          assignedEmployeeId: form.assignedEmployeeId || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Failed to save order");
      else {
        toast.success(editing ? "Order updated" : "Order created");
        setOrderModal(false);
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setSaving(true);
    try {
      const res = await fetch("/api/orders/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: payModal.id,
          amount: Number(payAmount),
          paymentMethod: payMethod,
          status: "PAID",
        }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Payment failed");
      else {
        toast.success("Payment recorded");
        setPayModal(null);
        load();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Order &amp; Billing Management</h1>
          <p className="text-sm text-muted-foreground">
            Track order milestones, delivery dates &amp; payment settlements
          </p>
        </div>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Create Order
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Orders ({orders.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 mb-5">
            <SearchBar value={search} onChange={setSearch} placeholder="Search order code or title..." className="w-72" />
            <FilterDropdown
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-44"
              options={[
                { label: "All Statuses", value: "" },
                { label: "Pending", value: "PENDING" },
                { label: "In Progress", value: "IN_PROGRESS" },
                { label: "Completed", value: "COMPLETED" },
                { label: "Overdue", value: "OVERDUE" },
                { label: "Cancelled", value: "CANCELLED" },
              ]}
            />
          </div>

          <DataTable
            loading={loading}
            data={orders}
            columns={[
              { key: "code", header: "Order ID", render: (o) => <span className="font-mono text-xs">{o.orderCode}</span> },
              {
                key: "title",
                header: "Order & Client",
                render: (o) => (
                  <div>
                    <p className="font-medium">{o.title}</p>
                    <p className="text-xs text-muted-foreground">{o.client?.companyName}</p>
                  </div>
                ),
              },
              { key: "owner", header: "Assigned To", render: (o) => o.assignedEmployee?.fullName || "Unassigned" },
              { key: "val", header: "Order Value", render: (o) => formatCurrency(o.orderValue) },
              {
                key: "paid",
                header: "Paid",
                render: (o) => {
                  const paid = (o.payments || [])
                    .filter((p: any) => p.status === "PAID")
                    .reduce((s: number, p: any) => s + p.amount, 0);
                  return formatCurrency(paid);
                },
              },
              { key: "due", header: "Delivery", render: (o) => new Date(o.deliveryDate).toLocaleDateString() },
              { key: "status", header: "Status", render: (o) => <StatusBadge status={o.status} /> },
              { key: "prog", header: "Progress", render: (o) => `${o.progress}%` },
              {
                key: "act",
                header: "Actions",
                render: (o) => (
                  <div className="flex gap-1">
                    {canManage && (
                      <Button variant="ghost" size="icon" onClick={() => openEdit(o)} title="Edit Order">
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setPayModal(o);
                        setPayAmount(String(o.orderValue));
                      }}
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Pay
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>

      <FormModal
        open={orderModal}
        onOpenChange={setOrderModal}
        title={editing ? `Edit Order (${editing.orderCode})` : "Create Order"}
      >
        <form onSubmit={handleSaveOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Client *</Label>
              <Select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                <option value="">Select client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName} ({c.name})</option>
                ))}
              </Select>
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
            <div className="space-y-1 sm:col-span-2">
              <Label>Order Title *</Label>
              <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Order Value *</Label>
              <Input type="number" min={0} required value={form.orderValue} onChange={(e) => setForm({ ...form, orderValue: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Delivery Date *</Label>
              <Input type="date" required value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="OVERDUE">Overdue</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Progress (%)</Label>
              <Input type="number" min={0} max={100} value={form.progress} onChange={(e) => setForm({ ...form, progress: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Description</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOrderModal(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Order"}</Button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={Boolean(payModal)}
        onOpenChange={(o) => !o && setPayModal(null)}
        title={payModal ? `Record Payment — ${payModal.orderCode}` : "Payment"}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="space-y-1">
            <Label>Amount (INR)</Label>
            <Input type="number" min={1} step="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Payment Method</Label>
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CREDIT_CARD">Credit Card</option>
              <option value="PAYPAL">PayPal</option>
              <option value="QR_CODE">QR Code / UPI</option>
              <option value="CASH">Cash</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPayModal(null)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Processing..." : "Record Payment"}</Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
