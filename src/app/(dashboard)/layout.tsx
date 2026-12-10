import React from "react";
import { requirePageSession } from "@/lib/auth/server";
import { AppShell } from "@/components/layout/app-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requirePageSession();
  return <AppShell session={session}>{children}</AppShell>;
}
