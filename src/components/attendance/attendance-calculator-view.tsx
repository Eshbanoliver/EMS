"use client";

import React, { useState } from "react";
import { Calculator } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

export function AttendanceCalculatorView() {
  const [totalDays, setTotalDays] = useState("30");
  const [presentDays, setPresentDays] = useState("26");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = Number(totalDays);
    const p = Number(presentDays);
    if (p > t) {
      toast.error("Present days cannot exceed total working days");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/payroll/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "attendance",
          totalDays: t,
          presentDays: p,
        }),
      });
      const d = await res.json();
      if (res.ok) setResult(d.result);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Attendance Calculator</h1>
        <p className="text-sm text-muted-foreground">
          Server-validated attendance percentage and compliance check (75% threshold)
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Calculate Attendance Rate</CardTitle>
          <CardDescription>Preserves the reference attendance rule evaluation</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCalculate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="totalDays">Total Working Days</Label>
                <Input
                  id="totalDays"
                  type="number"
                  min={1}
                  value={totalDays}
                  onChange={(e) => setTotalDays(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="presentDays">Present Days</Label>
                <Input
                  id="presentDays"
                  type="number"
                  min={0}
                  value={presentDays}
                  onChange={(e) => setPresentDays(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" disabled={loading}>
              <Calculator className="h-4 w-4" />
              {loading ? "Calculating..." : "Calculate"}
            </Button>
          </form>

          {result && (
            <div className="mt-6 rounded-xl border bg-muted/40 p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Attendance Percentage</span>
                <span className="text-xl font-bold">{result.percentage}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Present / Absent Days</span>
                <span>
                  {result.presentDays} present · {result.absentDays} absent
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t">
                <span className="text-muted-foreground">Compliance Status</span>
                <StatusBadge
                  status={result.status === "GOOD" ? "COMPLETED" : "OVERDUE"}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
