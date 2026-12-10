"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Lock, Mail, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", identifier: "admin", roleHint: "ADMIN" },
  { label: "Manager", identifier: "sarah.manager", roleHint: "MANAGER" },
  { label: "Employee", identifier: "john.doe", roleHint: "EMPLOYEE" },
  { label: "Telemarketing", identifier: "carlos.tele", roleHint: "TELEMARKETING" },
  { label: "Customer", identifier: "customer001", roleHint: "CUSTOMER" },
];

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [roleHint, setRoleHint] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, roleHint }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Login failed");
        return;
      }
      toast.success(`Welcome back, ${data.user.fullName}`);
      router.push(data.redirectTo);
      router.refresh();
    } catch {
      toast.error("Unable to reach authentication server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm mb-3">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">EMS Enterprise</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Sign in to access your role workspace
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Account Sign In</CardTitle>
            <CardDescription>
              Authenticated via PostgreSQL &amp; signed HTTP-only sessions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="roleHint">Role Filter (Optional)</Label>
                <Select
                  id="roleHint"
                  value={roleHint}
                  onChange={(e) => setRoleHint(e.target.value)}
                >
                  <option value="">Auto-detect from account</option>
                  <option value="ADMIN">Admin / Super Admin</option>
                  <option value="MANAGER">Manager</option>
                  <option value="EMPLOYEE">Employee</option>
                  <option value="TELEMARKETING">Telemarketing</option>
                  <option value="CUSTOMER">Customer</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="identifier">Username or Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="identifier"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. admin or john.doe@ems-enterprise.com"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Sign In
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 pt-4 border-t">
              <p className="text-xs font-medium text-muted-foreground mb-2">
                Seeded Local Demo Accounts (Password: <code>Demo@1234</code>):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.identifier}
                    type="button"
                    onClick={() => {
                      setIdentifier(acc.identifier);
                      setRoleHint(acc.roleHint);
                      setPassword("Demo@1234");
                    }}
                    className="text-xs rounded-md border px-2 py-1 hover:bg-muted transition-colors cursor-pointer"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
