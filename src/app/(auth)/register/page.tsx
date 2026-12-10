"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Phone,
  UserPlus,
  Briefcase,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";

interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

export default function EmployeeRegisterPage() {
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [loadingDepts, setLoadingDepts] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    departmentId: "",
    designation: "",
    employmentType: "FULL_TIME",
    joiningDate: new Date().toISOString().slice(0, 10),
    password: "",
    confirmPassword: "",
  });

  const [registered, setRegistered] = useState<{
    employeeCode: string;
    fullName: string;
    email: string;
    status: string;
    emailVerificationRequired: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/auth/register", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { departments: [] }))
      .then((d) => {
        const list = d.departments || [];
        setDepartments(list);
        if (list.length > 0) {
          setForm((prev) => ({
            ...prev,
            departmentId: prev.departmentId || list[0].id,
          }));
        }
      })
      .finally(() => setLoadingDepts(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || undefined,
          departmentId: form.departmentId,
          designation: form.designation,
          employmentType: form.employmentType,
          joiningDate: form.joiningDate || undefined,
          password: form.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Registration failed");
        return;
      }
      toast.success("Registration submitted successfully");
      setRegistered({
        employeeCode: data.employee.employeeCode,
        fullName: data.employee.fullName,
        email: data.employee.email,
        status: data.employee.status,
        emailVerificationRequired: Boolean(data.emailVerificationRequired),
        message: data.message,
      });
    } catch {
      toast.error("Unable to reach registration server");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!registered?.email) return;
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: registered.email }),
      });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Unable to resend verification email");
      else toast.success(d.message || "Verification email sent");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 py-8">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm mb-3">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Employee Self-Registration
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create your EMS profile — your unique Employee ID will be assigned automatically
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {registered ? "Registration Submitted" : "New Employee Details"}
            </CardTitle>
            <CardDescription>
              {registered
                ? "Your registration is recorded in PostgreSQL and requires email verification + Super Admin approval."
                : "No Employee ID needed. Once verified and approved, you can sign in with your Employee ID or Email."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {registered ? (
              <div className="space-y-4">
                <div className="rounded-lg border bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Generated Employee ID:{" "}
                    <span className="font-mono">{registered.employeeCode}</span>
                  </div>
                  <p className="text-muted-foreground">{registered.message}</p>
                  <p className="text-xs text-muted-foreground">
                    Account status: <span className="font-medium">PENDING_APPROVAL</span>
                  </p>
                </div>

                {registered.emailVerificationRequired && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={resending}
                    onClick={handleResend}
                  >
                    {resending ? "Sending..." : "Resend Verification Email"}
                  </Button>
                )}

                <Button asChild className="w-full">
                  <Link href="/login">
                    <ArrowLeft className="h-4 w-4" />
                    Back to Sign In
                  </Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input
                      id="fullName"
                      required
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({ ...form, fullName: e.target.value })
                      }
                      placeholder="e.g. Alex Morgan"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email">Work / Personal Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        required
                        className="pl-9"
                        value={form.email}
                        onChange={(e) =>
                          setForm({ ...form, email: e.target.value })
                        }
                        placeholder="alex@company.com"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone Number</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="phone"
                        required
                        className="pl-9"
                        value={form.phone}
                        onChange={(e) =>
                          setForm({ ...form, phone: e.target.value })
                        }
                        placeholder="+91 98765 43210"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="departmentId">Department</Label>
                    <Select
                      id="departmentId"
                      value={form.departmentId}
                      disabled={loadingDepts}
                      onChange={(e) =>
                        setForm({ ...form, departmentId: e.target.value })
                      }
                      required
                    >
                      {departments.length === 0 ? (
                        <option value="">Loading departments...</option>
                      ) : (
                        departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.code})
                          </option>
                        ))
                      )}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="designation">Designation</Label>
                    <div className="relative">
                      <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="designation"
                        required
                        className="pl-9"
                        value={form.designation}
                        onChange={(e) =>
                          setForm({ ...form, designation: e.target.value })
                        }
                        placeholder="Software Engineer"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="employmentType">Employment Type</Label>
                    <Select
                      id="employmentType"
                      value={form.employmentType}
                      onChange={(e) =>
                        setForm({ ...form, employmentType: e.target.value })
                      }
                    >
                      <option value="FULL_TIME">Full Time</option>
                      <option value="PART_TIME">Part Time</option>
                      <option value="CONTRACT">Contract</option>
                      <option value="INTERN">Intern</option>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="joiningDate">Joining Date</Label>
                    <Input
                      id="joiningDate"
                      type="date"
                      required
                      value={form.joiningDate}
                      onChange={(e) =>
                        setForm({ ...form, joiningDate: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">Create Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="password"
                        type="password"
                        required
                        minLength={8}
                        className="pl-9"
                        value={form.password}
                        onChange={(e) =>
                          setForm({ ...form, password: e.target.value })
                        }
                        placeholder="Min 8 chars, letter + number"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      required
                      minLength={8}
                      value={form.confirmPassword}
                      onChange={(e) =>
                        setForm({ ...form, confirmPassword: e.target.value })
                      }
                      placeholder="Repeat password"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating Registration...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      Register Employee Account
                    </>
                  )}
                </Button>

                <div className="text-center text-xs text-muted-foreground pt-2">
                  Already have an approved account?{" "}
                  <Link href="/login" className="text-primary hover:underline font-medium">
                    Sign in with Employee ID or Email
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
