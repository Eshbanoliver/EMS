"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Lock, Mail, ShieldCheck, Loader2, KeyRound, ArrowLeft, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

const ROLE_PRESETS = [
  { label: "Super Admin", identifier: "admin", roleHint: "ADMIN" },
  { label: "Manager", identifier: "sarah.manager", roleHint: "MANAGER" },
  { label: "Employee", identifier: "john.doe", roleHint: "EMPLOYEE" },
  { label: "Telemarketing", identifier: "carlos.tele", roleHint: "TELEMARKETING" },
  { label: "Customer", identifier: "customer001", roleHint: "CUSTOMER" },
];

type AuthMode = "login" | "forgot" | "update-password";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [roleHint, setRoleHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get("reset") === "ready") {
      setMode("update-password");
    } else if (searchParams.get("verified") === "pending_approval") {
      setBannerMessage(
        "Email verified! Your employee profile is still awaiting Super Admin approval."
      );
    } else if (searchParams.get("verified") === "1") {
      setBannerMessage("Email verified successfully. You may now sign in.");
    } else if (searchParams.get("pending") === "1") {
      setBannerMessage(
        "Your registration is pending Super Admin approval before dashboard access is enabled."
      );
    } else if (searchParams.get("error") === "invalid_or_expired_link") {
      toast.error("Verification or reset link is invalid or expired.");
    }
  }, [searchParams]);

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: unverifiedEmail }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Unable to resend verification email");
      else toast.success(d.message || "Verification email sent");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setUnverifiedEmail(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, roleHint }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsVerification && data.email) {
          setUnverifiedEmail(data.email);
        }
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

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to send reset link");
        return;
      }
      toast.success(data.message || "Reset instructions sent if email exists.");
      setMode("login");
    } catch {
      toast.error("Unable to reach authentication server");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to update password");
        return;
      }
      toast.success(data.message || "Password updated successfully");
      setNewPassword("");
      setConfirmPassword("");
      setMode("login");
      router.replace("/login");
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
            <CardTitle>
              {mode === "login"
                ? "Account Sign In"
                : mode === "forgot"
                ? "Reset Password"
                : "Set New Password"}
            </CardTitle>
            <CardDescription>
              {mode === "login"
                ? "Authenticated via Supabase Auth, PostgreSQL & RBAC"
                : mode === "forgot"
                ? "Enter your account email to receive a Supabase password reset link"
                : "Choose a strong new password (minimum 8 characters)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {bannerMessage && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200">
                {bannerMessage}
              </div>
            )}

            {unverifiedEmail && (
              <div className="mb-4 rounded-lg border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3 text-xs space-y-2">
                <p className="text-blue-900 dark:text-blue-100">
                  Email verification is required for <strong>{unverifiedEmail}</strong>.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleResendVerification}
                  disabled={loading}
                >
                  Resend Verification Email
                </Button>
              </div>
            )}

            {mode === "login" && (
              <>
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
                    <Label htmlFor="identifier">Employee ID, Username, or Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="identifier"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="e.g. EMP0001, admin, or john.doe@ems-enterprise.com"
                        className="pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      <button
                        type="button"
                        onClick={() => setMode("forgot")}
                        className="text-xs text-primary hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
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

                <div className="mt-4">
                  <Button variant="outline" className="w-full" asChild>
                    <Link href="/register">
                      <UserPlus className="h-4 w-4" />
                      New Employee Self-Registration
                    </Link>
                  </Button>
                </div>

                <div className="mt-6 pt-4 border-t">
                  <p className="text-xs font-medium text-muted-foreground mb-2">
                    Quick-fill role identifier:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_PRESETS.map((acc) => (
                      <button
                        key={acc.identifier}
                        type="button"
                        onClick={() => {
                          setIdentifier(acc.identifier);
                          setRoleHint(acc.roleHint);
                        }}
                        className="text-xs rounded-md border px-2 py-1 hover:bg-muted transition-colors cursor-pointer"
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {mode === "forgot" && (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="resetEmail">Account Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="resetEmail"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending reset link...
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      Send Reset Link
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => setMode("login")}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Sign In
                </Button>
              </form>
            )}

            {mode === "update-password" && (
              <form onSubmit={handleUpdatePassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Updating password...
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      Update Password
                    </>
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <LoginFormContent />
    </Suspense>
  );
}
