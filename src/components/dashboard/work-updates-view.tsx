"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DataTable, LoadingSkeleton } from "@/components/shared";
import { StatusBadge } from "@/components/shared/status-badge";

export function WorkUpdatesView({ isAdmin = true }: { isAdmin?: boolean }) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, lRes, fRes] = await Promise.all([
        fetch("/api/tasks", { cache: "no-store" }),
        fetch("/api/leads", { cache: "no-store" }),
        fetch("/api/feedback", { cache: "no-store" }),
      ]);
      if (tRes.ok) setTasks((await tRes.json()).tasks || []);
      if (lRes.ok) setLeads((await lRes.json()).leads || []);
      if (fRes.ok) setFeedbacks((await fRes.json()).feedbacks || []);
      setLastUpdated(new Date().toLocaleTimeString());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, []);

  if (loading && tasks.length === 0) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Work Updates Monitoring</h1>
          <p className="text-sm text-muted-foreground">
            Live database-backed updates across tasks, telemarketing, and customer feedback
            {lastUpdated ? ` · Last synced at ${lastUpdated}` : ""}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Sync Now
        </Button>
      </div>

      <Tabs defaultValue="tasks">
        <TabsList>
          <TabsTrigger value="tasks">Employee &amp; Manager Tasks ({tasks.length})</TabsTrigger>
          <TabsTrigger value="telemarketing">Telemarketing Leads ({leads.length})</TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="feedback">Customer Feedback ({feedbacks.length})</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="tasks">
          <Card>
            <CardHeader>
              <CardTitle>Live Task Execution</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={tasks}
                columns={[
                  { key: "code", header: "Code", render: (t) => <span className="font-mono text-xs">{t.taskCode}</span> },
                  { key: "title", header: "Task", render: (t) => <span className="font-medium">{t.title}</span> },
                  { key: "assignee", header: "Assignee", render: (t) => t.assignedTo?.fullName || "-" },
                  { key: "manager", header: "Assigned By", render: (t) => t.assignedBy?.fullName || "Admin" },
                  { key: "priority", header: "Priority", render: (t) => <StatusBadge status={t.priority} /> },
                  { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
                  {
                    key: "progress",
                    header: "Progress",
                    render: (t) => (
                      <div className="flex items-center gap-2 min-w-[110px]">
                        <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-primary" style={{ width: `${t.progress}%` }} />
                        </div>
                        <span className="text-xs font-medium">{t.progress}%</span>
                      </div>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="telemarketing">
          <Card>
            <CardHeader>
              <CardTitle>Telemarketing Operations</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={leads}
                columns={[
                  { key: "code", header: "Lead ID", render: (l) => <span className="font-mono text-xs">{l.leadCode}</span> },
                  { key: "customer", header: "Lead", render: (l) => `${l.customerName} (${l.company})` },
                  { key: "agent", header: "Agent", render: (l) => l.assignedTo?.fullName || "Unassigned" },
                  { key: "status", header: "Status", render: (l) => <StatusBadge status={l.status} /> },
                  { key: "calls", header: "Calls", render: (l) => l.callLogs?.length || 0 },
                  {
                    key: "last",
                    header: "Last Contact",
                    render: (l) => (l.lastContactDate ? new Date(l.lastContactDate).toLocaleDateString() : "Never"),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {isAdmin && (
          <TabsContent value="feedback">
            <Card>
              <CardHeader>
                <CardTitle>Customer Feedback Stream</CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={feedbacks}
                  columns={[
                    { key: "customer", header: "Customer", render: (f) => f.customerName },
                    { key: "category", header: "Category", render: (f) => f.category },
                    { key: "rating", header: "Rating", render: (f) => `${f.rating}/5 ★` },
                    { key: "priority", header: "Priority", render: (f) => <StatusBadge status={f.priority} /> },
                    { key: "status", header: "Status", render: (f) => <StatusBadge status={f.status} /> },
                  ]}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
