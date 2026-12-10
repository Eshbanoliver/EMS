"use client";

import React, { useEffect, useState } from "react";
import { Save, Plus, Trash2, FileSpreadsheet, RefreshCw, RotateCcw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/shared/status-badge";
import { toast } from "sonner";

export function SettingsWorkspace() {
  const [rule, setRule] = useState({
    timezone: "Asia/Kolkata",
    officeStartTime: "09:30",
    officeEndTime: "18:00",
    lateArrivalLimit: "09:40",
    halfDayLimit: "13:30",
    halfDayHoursThreshold: "4",
    minimumWorkingHours: "8",
    overtimeStartTime: "18:00",
    overtimeRateMultiplier: "1.5",
    latePenaltyRate: "0.1",
    halfDayPenaltyRate: "0.5",
    unpaidLeaveDeductionRate: "1.0",
    weeklyOffDays: "SUNDAY",
  });

  const [holidays, setHolidays] = useState<any[]>([]);
  const [newHoliday, setNewHoliday] = useState({ name: "", dateKey: "" });
  const [maxUploadMb, setMaxUploadMb] = useState("10");
  const [companyName, setCompanyName] = useState("EMS Enterprise Solutions");
  const [saving, setSaving] = useState(false);
  const [sheetsInfo, setSheetsInfo] = useState<any>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);

  const load = async () => {
    const [res, gsRes] = await Promise.all([
      fetch("/api/settings", { cache: "no-store" }),
      fetch("/api/integrations/google-sheets", { cache: "no-store" }),
    ]);
    if (gsRes.ok) {
      setSheetsInfo(await gsRes.json());
    }
    if (!res.ok) return;
    const d = await res.json();
    if (d.rule) {
      setRule({
        timezone: d.rule.timezone,
        officeStartTime: d.rule.officeStartTime,
        officeEndTime: d.rule.officeEndTime,
        lateArrivalLimit: d.rule.lateArrivalLimit,
        halfDayLimit: d.rule.halfDayLimit,
        halfDayHoursThreshold: String(d.rule.halfDayHoursThreshold ?? 4),
        minimumWorkingHours: String(d.rule.minimumWorkingHours),
        overtimeStartTime: d.rule.overtimeStartTime,
        overtimeRateMultiplier: String(d.rule.overtimeRateMultiplier),
        latePenaltyRate: String(d.rule.latePenaltyRate),
        halfDayPenaltyRate: String(d.rule.halfDayPenaltyRate),
        unpaidLeaveDeductionRate: String(d.rule.unpaidLeaveDeductionRate),
        weeklyOffDays: (d.rule.weeklyOffDays || ["SUNDAY"]).join(","),
      });
    }
    setHolidays(d.holidays || []);
    const maxS = (d.settings || []).find((s: any) => s.key === "max_upload_size_mb");
    if (maxS) setMaxUploadMb(maxS.value);
    const compS = (d.settings || []).find((s: any) => s.key === "company_name");
    if (compS) setCompanyName(compS.value);
  };

  useEffect(() => {
    load();
  }, []);

  const triggerSheetsSync = async (action: "sync_all" | "retry") => {
    setSyncingSheets(true);
    try {
      const res = await fetch("/api/integrations/google-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await res.json();
      if (action === "retry") {
        toast.info(`Retried ${d.retried ?? 0} failed sync(s): ${d.succeeded ?? 0} resolved`);
      } else if (d.status === "SUCCESS") {
        toast.success("All 8 Google Sheets tabs synchronized");
      } else if (d.status === "SKIPPED") {
        toast.info(d.error || "Configure Google Sheets credentials in .env.local first");
      } else {
        toast.error(d.error || "Google Sheets sync failed");
      }
      load();
    } finally {
      setSyncingSheets(false);
    }
  };

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/attendance/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...rule,
          halfDayHoursThreshold: Number(rule.halfDayHoursThreshold),
          minimumWorkingHours: Number(rule.minimumWorkingHours),
          overtimeRateMultiplier: Number(rule.overtimeRateMultiplier),
          latePenaltyRate: Number(rule.latePenaltyRate),
          halfDayPenaltyRate: Number(rule.halfDayPenaltyRate),
          unpaidLeaveDeductionRate: Number(rule.unpaidLeaveDeductionRate),
          weeklyOffDays: rule.weeklyOffDays
            .split(",")
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Failed to update rules");
      else toast.success("Attendance & salary rules saved");
    } finally {
      setSaving(false);
    }
  };

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/attendance/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newHoliday),
    });
    if (res.ok) {
      toast.success("Holiday added");
      setNewHoliday({ name: "", dateKey: "" });
      load();
    } else {
      toast.error("Failed to add holiday");
    }
  };

  const removeHoliday = async (id: string) => {
    await fetch(`/api/attendance/holidays?id=${id}`, { method: "DELETE" });
    load();
  };

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: [
          { key: "max_upload_size_mb", value: maxUploadMb },
          { key: "company_name", value: companyName },
        ],
      }),
    });
    if (res.ok) toast.success("System settings saved");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">System Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure attendance thresholds, salary penalty/overtime rates, holidays &amp; upload limits
        </p>
      </div>

      <Tabs defaultValue="rules">
        <TabsList>
          <TabsTrigger value="rules">Attendance &amp; Salary Rules</TabsTrigger>
          <TabsTrigger value="holidays">Holiday Calendar ({holidays.length})</TabsTrigger>
          <TabsTrigger value="sheets">Google Sheets Sync</TabsTrigger>
          <TabsTrigger value="general">General &amp; Storage</TabsTrigger>
        </TabsList>

        <TabsContent value="rules">
          <Card>
            <CardHeader>
              <CardTitle>Corporate Attendance &amp; Payroll Policy</CardTitle>
              <CardDescription>Default timezone is Asia/Kolkata (09:30 AM start, 10m grace, 4h half-day threshold)</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveRules} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    ["timezone", "Timezone", "text"],
                    ["officeStartTime", "Office Start Time", "time"],
                    ["officeEndTime", "Office End Time", "time"],
                    ["lateArrivalLimit", "Late Arrival Limit (Grace Cutoff)", "time"],
                    ["halfDayHoursThreshold", "Half-Day Threshold (Hours)", "number"],
                    ["halfDayLimit", "Half-Day Limit Time", "time"],
                    ["overtimeStartTime", "Overtime Start Time", "time"],
                    ["minimumWorkingHours", "Minimum Working Hours", "number"],
                    ["overtimeRateMultiplier", "Overtime Multiplier", "number"],
                    ["latePenaltyRate", "Late Penalty Rate (per day fraction)", "number"],
                    ["halfDayPenaltyRate", "Half-Day Penalty Rate", "number"],
                    ["unpaidLeaveDeductionRate", "Unpaid Leave Deduction Rate", "number"],
                    ["weeklyOffDays", "Weekly Off Days (comma-separated)", "text"],
                  ].map(([key, label, type]) => (
                    <div key={key} className="space-y-1">
                      <Label>{label}</Label>
                      <Input
                        type={type}
                        step="0.05"
                        value={(rule as any)[key]}
                        onChange={(e) => setRule({ ...rule, [key]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Policy Rules"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="holidays" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Add Public Holiday</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addHoliday} className="flex flex-wrap gap-3 items-end">
                <div className="space-y-1">
                  <Label>Holiday Name</Label>
                  <Input required value={newHoliday.name} onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Date</Label>
                  <Input type="date" required value={newHoliday.dateKey} onChange={(e) => setNewHoliday({ ...newHoliday, dateKey: e.target.value })} />
                </div>
                <Button type="submit">
                  <Plus className="h-4 w-4" /> Add Holiday
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Configured Holidays</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {holidays.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <span className="font-mono text-xs mr-2 text-muted-foreground">{h.dateKey}</span>
                    <span className="font-medium">{h.name}</span>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => removeHoliday(h.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sheets" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5" />
                  Google Sheets Synchronization
                </CardTitle>
                <CardDescription>
                  PostgreSQL remains the primary database. Attendance, leaves, holidays, departments, reports &amp; audit logs sync automatically.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  disabled={syncingSheets}
                  onClick={() => triggerSheetsSync("retry")}
                >
                  <RotateCcw className="h-4 w-4" />
                  Retry Failed ({sheetsInfo?.failedCount ?? 0})
                </Button>
                <Button
                  disabled={syncingSheets}
                  onClick={() => triggerSheetsSync("sync_all")}
                >
                  <RefreshCw className={`h-4 w-4 ${syncingSheets ? "animate-spin" : ""}`} />
                  {syncingSheets ? "Syncing..." : "Sync Now"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Configuration Status</p>
                  <p className="font-medium mt-1">
                    {sheetsInfo?.configured
                      ? "Configured & Active"
                      : "Pending .env.local Credentials"}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Last Successful Sync</p>
                  <p className="font-medium mt-1">
                    {sheetsInfo?.lastSuccessfulSyncAt
                      ? new Date(sheetsInfo.lastSuccessfulSyncAt).toLocaleString()
                      : "Never synced"}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Managed Tabs (8)</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {(sheetsInfo?.tabs || []).join(", ")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Recent Sync Logs</p>
                {(sheetsInfo?.recentLogs || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No synchronization attempts logged yet.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {(sheetsInfo?.recentLogs || []).map((log: any) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                      >
                        <div>
                          <span className="font-medium">{log.syncType}</span> ·{" "}
                          <span className="text-muted-foreground">
                            {log.recordsSynced} record(s)
                          </span>
                          {log.errorMessage && (
                            <p className="text-muted-foreground mt-0.5">{log.errorMessage}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={log.status} />
                          <span className="text-muted-foreground">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>Organization &amp; Upload Limits</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveGeneral} className="space-y-4 max-w-md">
                <div className="space-y-1">
                  <Label>Organization Name</Label>
                  <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Maximum Upload Size (MB)</Label>
                  <Input type="number" min={1} max={100} value={maxUploadMb} onChange={(e) => setMaxUploadMb(e.target.value)} />
                </div>
                <Button type="submit">
                  <Save className="h-4 w-4" /> Save Settings
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
