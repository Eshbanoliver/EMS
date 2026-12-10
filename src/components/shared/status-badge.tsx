import React from "react";
import { Badge } from "@/components/ui/badge";

const STATUS_MAP: Record<
  string,
  { label: string; variant: "success" | "warning" | "danger" | "info" | "secondary" | "default" }
> = {
  PENDING_APPROVAL: { label: "Pending Approval", variant: "warning" },
  ACTIVE: { label: "Active", variant: "success" },
  INACTIVE: { label: "Inactive", variant: "secondary" },
  ARCHIVED: { label: "Archived", variant: "secondary" },
  ON_LEAVE: { label: "On Leave", variant: "warning" },
  TERMINATED: { label: "Terminated", variant: "danger" },
  PRESENT: { label: "Present", variant: "success" },
  LATE: { label: "Late", variant: "warning" },
  HALF_DAY: { label: "Half Day", variant: "warning" },
  ABSENT: { label: "Absent", variant: "danger" },
  LEAVE: { label: "Leave", variant: "info" },
  HOLIDAY: { label: "Holiday", variant: "info" },
  NOT_STARTED: { label: "Not Started", variant: "secondary" },
  PENDING: { label: "Pending", variant: "warning" },
  ACCEPTED: { label: "Accepted", variant: "info" },
  IN_PROGRESS: { label: "In Progress", variant: "info" },
  UNDER_REVIEW: { label: "Under Review", variant: "warning" },
  COMPLETED: { label: "Completed", variant: "success" },
  OVERDUE: { label: "Overdue", variant: "danger" },
  SCHEDULED: { label: "Scheduled", variant: "info" },
  CANCELLED: { label: "Cancelled", variant: "secondary" },
  DRAFT: { label: "Draft", variant: "secondary" },
  SUBMITTED: { label: "Submitted", variant: "info" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Rejected", variant: "danger" },
  FINALIZED: { label: "Finalized", variant: "success" },
  PAID: { label: "Paid", variant: "success" },
  PARTIAL: { label: "Partial", variant: "warning" },
  RESPONDED: { label: "Responded", variant: "info" },
  URGENT: { label: "Urgent", variant: "danger" },
  RESOLVED: { label: "Resolved", variant: "success" },
  NEW: { label: "New", variant: "info" },
  CONTACTED: { label: "Contacted", variant: "info" },
  FOLLOW_UP: { label: "Follow-up", variant: "warning" },
  INTERESTED: { label: "Interested", variant: "success" },
  NOT_INTERESTED: { label: "Not Interested", variant: "secondary" },
  CONVERTED: { label: "Converted", variant: "success" },
  CLOSED: { label: "Closed", variant: "secondary" },
  OPEN: { label: "Open", variant: "info" },
  WAITING_FOR_CUSTOMER: { label: "Waiting on Customer", variant: "warning" },
  HIGH: { label: "High", variant: "danger" },
  MEDIUM: { label: "Medium", variant: "warning" },
  LOW: { label: "Low", variant: "success" },
  SUCCESS: { label: "Success", variant: "success" },
  FAILED: { label: "Failed", variant: "danger" },
  SKIPPED: { label: "Skipped", variant: "secondary" },
};

export function StatusBadge({ status }: { status: string }) {
  const key = status?.toUpperCase().replace(/[\s-]+/g, "_") || "";
  const cfg = STATUS_MAP[key] || {
    label: status.replace(/_/g, " "),
    variant: "secondary" as const,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
