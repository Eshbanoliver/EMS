"use client";

import React, { useEffect, useState } from "react";
import { Banknote, Calculator, Download, Play } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

export function SalaryPayrollView({ isAdmin = true }: { isAdmin?: boolean }) {
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [workingDays, setWorkingDays] = useState("30");
  const [payrolls, setPayrolls] = useState<any[]>([]);
  const [payslips, setPayslips] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);

  // Interactive calculator state (calculated via server POST /api/payroll/calculate)
  const [calcForm, setCalcForm] = useState({
    monthlySalary: "60000",
    workingDaysInMonth: "30",
    presentDays: "24",
    lateDays: "2",
    halfDays: "1",
    absentDays: "1",
    unpaidLeaveDays: "0",
    approvedOvertimeHours: "6",
    allowances: "2500",
    bonuses: "0",
    otherDeductions: "0",
  });
  const [calcResult, setCalcResult] = useState<any>(null);

  const loadPayroll = async () => {
    const res = await fetch("/api/payroll", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setPayrolls(d.payrolls || []);
      setPayslips(d.payslips || []);
    }
  };

  useEffect(() => {
    loadPayroll();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch("/api/payroll/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: Number(month),
          year: Number(year),
          workingDaysInMonth: Number(workingDays),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Payroll generation failed");
        return;
      }
      toast.success("Monthly payroll generated and payslips stored");
      loadPayroll();
    } finally {
      setGenerating(false);
    }
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/payroll/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "salary",
        monthlySalary: Number(calcForm.monthlySalary),
        workingDaysInMonth: Number(calcForm.workingDaysInMonth),
        presentDays: Number(calcForm.presentDays),
        lateDays: Number(calcForm.lateDays),
        halfDays: Number(calcForm.halfDays),
        absentDays: Number(calcForm.absentDays),
        unpaidLeaveDays: Number(calcForm.unpaidLeaveDays),
        approvedOvertimeHours: Number(calcForm.approvedOvertimeHours),
        allowances: Number(calcForm.allowances),
        bonuses: Number(calcForm.bonuses),
        otherDeductions: Number(calcForm.otherDeductions),
      }),
    });
    const d = await res.json();
    if (res.ok) setCalcResult(d.result);
    else toast.error(d.error || "Calculation failed");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Salary &amp; Payroll</h1>
        <p className="text-sm text-muted-foreground">
          Server-side payroll generation, penalty/overtime rules &amp; PDF payslips
        </p>
      </div>

      <Tabs defaultValue={isAdmin ? "payroll" : "calculator"}>
        <TabsList>
          {isAdmin && <TabsTrigger value="payroll">Monthly Payroll Runs</TabsTrigger>}
          <TabsTrigger value="payslips">Payslips ({payslips.length})</TabsTrigger>
          <TabsTrigger value="calculator">Salary Calculator</TabsTrigger>
        </TabsList>

        {isAdmin && (
          <TabsContent value="payroll" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Generate Monthly Payroll</CardTitle>
                <CardDescription>
                  Calculates salaries from attendance records, approved overtime, unpaid leaves &amp; configured rules
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleGenerate} className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label>Month (1-12)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                      className="w-28"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Year</Label>
                    <Input
                      type="number"
                      min={2020}
                      max={2100}
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="w-32"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Working Days</Label>
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={workingDays}
                      onChange={(e) => setWorkingDays(e.target.value)}
                      className="w-28"
                    />
                  </div>
                  <Button type="submit" disabled={generating}>
                    <Play className="h-4 w-4" />
                    {generating ? "Generating..." : "Run Payroll"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payroll History</CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={payrolls}
                  columns={[
                    {
                      key: "period",
                      header: "Period",
                      render: (p) => `${String(p.month).padStart(2, "0")}/${p.year}`,
                    },
                    { key: "count", header: "Employees", render: (p) => p.totalEmployees },
                    { key: "gross", header: "Total Gross", render: (p) => formatCurrency(p.totalGross) },
                    { key: "ded", header: "Total Deductions", render: (p) => formatCurrency(p.totalDeductions) },
                    { key: "net", header: "Total Net", render: (p) => <strong>{formatCurrency(p.totalNet)}</strong> },
                    { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
                  ]}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="payslips">
          <Card>
            <CardHeader>
              <CardTitle>Generated Payslips</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={payslips}
                columns={[
                  {
                    key: "period",
                    header: "Period",
                    render: (p) => `${String(p.month).padStart(2, "0")}/${p.year}`,
                  },
                  { key: "emp", header: "Employee", render: (p) => p.employee?.fullName || "-" },
                  { key: "base", header: "Base", render: (p) => formatCurrency(p.baseSalary) },
                  { key: "ot", header: "Overtime Pay", render: (p) => formatCurrency(p.overtimePay) },
                  {
                    key: "ded",
                    header: "Penalties & Leave Ded.",
                    render: (p) =>
                      formatCurrency(
                        p.latePenalty + p.halfDayDeduction + p.unpaidLeaveDeduction + p.otherDeductions
                      ),
                  },
                  { key: "net", header: "Net Salary", render: (p) => <strong>{formatCurrency(p.netSalary)}</strong> },
                  {
                    key: "pdf",
                    header: "Export",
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
        </TabsContent>

        <TabsContent value="calculator">
          <Card>
            <CardHeader>
              <CardTitle>Server-Side Salary Calculator</CardTitle>
              <CardDescription>
                Formula: Monthly Salary + Approved Overtime + Allowances - Late Penalties - Half-Day Deductions - Unpaid Leave Deductions
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <form onSubmit={handleCalculate} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    ["monthlySalary", "Monthly Salary"],
                    ["workingDaysInMonth", "Working Days"],
                    ["presentDays", "Present Days"],
                    ["lateDays", "Late Days"],
                    ["halfDays", "Half Days"],
                    ["absentDays", "Absent Days"],
                    ["unpaidLeaveDays", "Unpaid Leave Days"],
                    ["approvedOvertimeHours", "Approved Overtime (hrs)"],
                    ["allowances", "Allowances"],
                    ["bonuses", "Bonuses"],
                    ["otherDeductions", "Other Deductions"],
                  ].map(([key, label]) => (
                    <div key={key} className="space-y-1">
                      <Label>{label}</Label>
                      <Input
                        type="number"
                        step="0.5"
                        min={0}
                        value={(calcForm as any)[key]}
                        onChange={(e) =>
                          setCalcForm({ ...calcForm, [key]: e.target.value })
                        }
                      />
                    </div>
                  ))}
                </div>
                <Button type="submit">
                  <Calculator className="h-4 w-4" /> Calculate on Server
                </Button>
              </form>

              {calcResult && (
                <div className="rounded-xl border p-4 bg-muted/40 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="flex justify-between">
                    <span>Base Salary</span>
                    <span>{formatCurrency(calcResult.baseSalary)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-600">
                    <span>Approved Overtime Pay</span>
                    <span>+{formatCurrency(calcResult.overtimePay)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-600">
                    <span>Allowances &amp; Bonuses</span>
                    <span>+{formatCurrency(calcResult.allowances + calcResult.bonuses)}</span>
                  </div>
                  <div className="flex justify-between text-destructive">
                    <span>Late Penalties</span>
                    <span>-{formatCurrency(calcResult.latePenalty)}</span>
                  </div>
                  <div className="flex justify-between text-destructive">
                    <span>Half-Day Deductions</span>
                    <span>-{formatCurrency(calcResult.halfDayDeduction)}</span>
                  </div>
                  <div className="flex justify-between text-destructive">
                    <span>Unpaid Leave / Absence</span>
                    <span>-{formatCurrency(calcResult.unpaidLeaveDeduction)}</span>
                  </div>
                  <div className="sm:col-span-2 flex justify-between items-center pt-3 border-t text-base font-bold">
                    <span className="flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-primary" /> Net Calculated Salary
                    </span>
                    <span className="text-primary">{formatCurrency(calcResult.netSalary)}</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
