"use client";

import React, { useEffect, useState } from "react";
import { CreditCard, CheckCircle2, Clock, QrCode, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DashboardCard } from "@/components/shared/dashboard-card";
import { DataTable, FormModal, LoadingSkeleton } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function CustomerProfileView() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [fbCategory, setFbCategory] = useState("Service Quality");
  const [fbRating, setFbRating] = useState("5");
  const [fbDesc, setFbDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setData(d);
        setName(d.client?.name || "");
        setPhone(d.client?.phone || "");
        setAddress(d.client?.address || "");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.client?.id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/clients/${data.client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, address }),
      });
      if (res.ok) {
        toast.success("Contact details updated");
        load();
      } else {
        toast.error("Failed to update profile");
      }
    } finally {
      setSaving(false);
    }
  };

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: name || "Customer",
        category: fbCategory,
        rating: Number(fbRating),
        description: fbDesc,
      }),
    });
    if (res.ok) {
      toast.success("Thank you for your feedback!");
      setFbDesc("");
    } else {
      toast.error("Failed to submit feedback");
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile Management</h1>
        <p className="text-sm text-muted-foreground">
          Update permitted contact details, access documents &amp; submit feedback
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Contact Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={updateProfile} className="space-y-3">
              <div className="space-y-1">
                <Label>Client Code</Label>
                <Input disabled value={data?.client?.clientCode || "—"} />
              </div>
              <div className="space-y-1">
                <Label>Company</Label>
                <Input disabled value={data?.client?.companyName || "—"} />
              </div>
              <div className="space-y-1">
                <Label>Contact Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Address</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Update Contact Details"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Submit Service Feedback</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitFeedback} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Category</Label>
                  <Input value={fbCategory} onChange={(e) => setFbCategory(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Rating (1-5)</Label>
                  <Select value={fbRating} onChange={(e) => setFbRating(e.target.value)}>
                    <option value="5">5 - Excellent</option>
                    <option value="4">4 - Good</option>
                    <option value="3">3 - Average</option>
                    <option value="2">2 - Poor</option>
                    <option value="1">1 - Very Poor</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Comments *</Label>
                <Textarea
                  required
                  value={fbDesc}
                  onChange={(e) => setFbDesc(e.target.value)}
                  placeholder="Share your experience..."
                />
              </div>
              <Button type="submit">
                <Star className="h-4 w-4" /> Submit Feedback
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <DocumentsWorkspace />
    </div>
  );
}

export function CustomerBillingView() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [payModal, setPayModal] = useState<any | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("QR_CODE");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.ok) setOrders((await res.json()).orders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const totalPaid = orders.reduce(
    (sum, o) =>
      sum +
      (o.payments || [])
        .filter((p: any) => p.status === "PAID")
        .reduce((ps: number, p: any) => ps + p.amount, 0),
    0
  );
  const totalValue = orders.reduce((s, o) => s + o.orderValue, 0);
  const pendingBalance = Math.max(0, totalValue - totalPaid);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    const res = await fetch("/api/orders/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: payModal.id,
        amount: Number(amount),
        paymentMethod: method,
        status: "PAID",
      }),
    });
    if (res.ok) {
      toast.success("Payment recorded");
      setPayModal(null);
      load();
    } else {
      toast.error("Payment failed");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Billing Information</h1>
        <p className="text-sm text-muted-foreground">
          Invoices, payment history &amp; outstanding order balances
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <DashboardCard title="Total Billed" value={formatCurrency(totalValue)} icon={CreditCard} tone="primary" />
        <DashboardCard title="Total Paid" value={formatCurrency(totalPaid)} icon={CheckCircle2} tone="success" />
        <DashboardCard title="Pending Balance" value={formatCurrency(pendingBalance)} icon={Clock} tone="warning" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Order Invoices &amp; Payments</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            loading={loading}
            data={orders}
            columns={[
              { key: "code", header: "Order ID", render: (o) => <span className="font-mono text-xs">{o.orderCode}</span> },
              { key: "title", header: "Service / Order", render: (o) => o.title },
              { key: "total", header: "Total Value", render: (o) => formatCurrency(o.orderValue) },
              {
                key: "paid",
                header: "Paid",
                render: (o) => {
                  const p = (o.payments || [])
                    .filter((x: any) => x.status === "PAID")
                    .reduce((s: number, x: any) => s + x.amount, 0);
                  return formatCurrency(p);
                },
              },
              { key: "status", header: "Order Status", render: (o) => <StatusBadge status={o.status} /> },
              {
                key: "act",
                header: "Payment",
                render: (o) => {
                  const paid = (o.payments || [])
                    .filter((x: any) => x.status === "PAID")
                    .reduce((s: number, x: any) => s + x.amount, 0);
                  const due = Math.max(0, o.orderValue - paid);
                  return due > 0 ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setPayModal(o);
                        setAmount(String(due));
                      }}
                    >
                      <QrCode className="h-3.5 w-3.5" /> Pay {formatCurrency(due)}
                    </Button>
                  ) : (
                    <StatusBadge status="PAID" />
                  );
                },
              },
            ]}
          />
        </CardContent>
      </Card>

      <FormModal
        open={Boolean(payModal)}
        onOpenChange={(o) => !o && setPayModal(null)}
        title={payModal ? `Pay Invoice — ${payModal.orderCode}` : "Payment"}
      >
        <form onSubmit={handlePay} className="space-y-4 text-sm">
          <div className="space-y-1">
            <Label>Amount (INR)</Label>
            <Input type="number" step="0.01" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Payment Method</Label>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="QR_CODE">QR Code / UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CREDIT_CARD">Credit / Debit Card</option>
              <option value="PAYPAL">PayPal</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPayModal(null)}>Cancel</Button>
            <Button type="submit">Confirm Payment</Button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
