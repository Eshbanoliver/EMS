import React from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface DashboardCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: "primary" | "success" | "warning" | "danger" | "info" | "neutral";
  className?: string;
}

const toneClasses: Record<NonNullable<DashboardCardProps["tone"]>, string> = {
  primary: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400",
  success: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
  warning: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
  danger: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400",
  info: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400",
  neutral: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function DashboardCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "primary",
  className,
}: DashboardCardProps) {
  return (
    <Card className={cn("transition-shadow hover:shadow-sm", className)}>
      <CardContent className="p-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {title}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight truncate">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-muted-foreground truncate">
              {subtitle}
            </p>
          )}
        </div>
        <div className={cn("rounded-lg p-2.5 shrink-0", toneClasses[tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}
