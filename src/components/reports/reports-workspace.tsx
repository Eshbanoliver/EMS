"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LoadingSkeleton, EmptyState } from "@/components/shared";

const REPORT_TYPES = [
  { value: "employee-performance", label: "Employee Performance", adminOnly: false },
  { value: "attendance", label: "Attendance Summary", adminOnly: false },
  { value: "late-arrivals", label: "Late Arrivals", adminOnly: false },
  { value: "absence", label: "Absence Report", adminOnly: false },
  { value: "overtime", label: "Overtime Report", adminOnly: false },
  { value: "monthly-salary", label: "Monthly Salary & Payroll", adminOnly: true },
  { value: "task-completion", label: "Task Completion", adminOnly: false },
  { value: "overdue-tasks", label: "Overdue Tasks", adminOnly: false },
  { value: "department-performance", label: "Department Performance", adminOnly: false },
  { value: "telemarketing-performance", label: "Telemarketing Performance", adminOnly: false },
  { value: "client-revenue", label: "Client Revenue", adminOnly: false },
  { value: "order-performance", label: "Order Performance", adminOnly: false },
];

export function ReportsWorkspace({ isAdmin = true }: { isAdmin?: boolean }) {
  const availableReports = REPORT_TYPES.filter((r) => isAdmin || !r.adminOnly);
  const [type, setType] = useState(availableReports[0].value);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<{ headers: string[]; rows: (string | number)[][] } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        type,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      });
      const res = await fetch(`/api/reports?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setReport(await res.json());
    } finally {
      setLoading(false);
    }
  }, [type, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const exportUrl = (format: "csv" | "pdf") => {
    const qs = new URLSearchParams({
      type,
      format,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    return `/api/reports/export?${qs.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-muted-foreground">
            Centralized database reports with date-range filters, CSV &amp; PDF exports
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={exportUrl("csv")}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </a>
          </Button>
          <Button size="sm" asChild>
            <a href={exportUrl("pdf")}>
              <FileText className="h-4 w-4" /> Export PDF
            </a>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Report Controls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Report Type</Label>
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                {availableReports.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>From Date</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>To Date</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton />
          ) : !report || report.rows.length === 0 ? (
            <EmptyState title="No report records for selected criteria" />
          ) : (
            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    {report.headers.map((h) => (
                      <th key={h} className="p-3 text-left font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="border-b last:border-0 hover:bg-muted/30">
                      {row.map((cell, ci) => (
                        <td key={ci} className="p-3 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
