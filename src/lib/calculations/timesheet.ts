import type { TaskStatus } from "@prisma/client";

export type TaskTimingCategory = "ontime" | "upcoming" | "overdue";

export function calculateTaskDuration(
  acceptedAt: Date | null | undefined,
  deliveryDeadline: Date
): string {
  if (!acceptedAt) return "Not accepted";
  const diffMs = deliveryDeadline.getTime() - acceptedAt.getTime();
  if (diffMs <= 0) return "0h";

  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  return `${totalHours}h`;
}

export function calculateRemainingTime(
  deliveryDeadline: Date,
  status: TaskStatus,
  now: Date = new Date()
): {
  text: string;
  tone: "success" | "warning" | "danger";
  isOverdue: boolean;
} {
  if (status === "COMPLETED") {
    return { text: "Completed", tone: "success", isOverdue: false };
  }

  const diffMs = deliveryDeadline.getTime() - now.getTime();
  if (diffMs < 0) {
    const overdueMs = Math.abs(diffMs);
    const overdueHours = Math.floor(overdueMs / (1000 * 60 * 60));
    const overdueDays = Math.floor(overdueHours / 24);
    const remHours = overdueHours % 24;

    return {
      text:
        overdueDays > 0
          ? `${overdueDays}d ${remHours}h overdue`
          : `${overdueHours}h overdue`,
      tone: "danger",
      isOverdue: true,
    };
  }

  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  const tone = totalHours < 48 ? "warning" : "success";
  const text =
    days > 0
      ? `${days}d ${hours}h remaining`
      : totalHours > 0
        ? `${totalHours}h ${minutes}m remaining`
        : `${minutes}m remaining`;

  return { text, tone, isOverdue: false };
}

export function getTaskTimingStatus(
  deliveryDeadline: Date,
  status: TaskStatus,
  now: Date = new Date()
): TaskTimingCategory {
  if (status === "COMPLETED") return "ontime";
  const diffMs = deliveryDeadline.getTime() - now.getTime();
  if (diffMs < 0 || status === "OVERDUE") return "overdue";
  if (diffMs < 24 * 60 * 60 * 1000) return "upcoming";
  return "ontime";
}

export function computeEffectiveTaskStatus(
  status: TaskStatus,
  deliveryDeadline: Date,
  now: Date = new Date()
): TaskStatus {
  if (status === "COMPLETED") return "COMPLETED";
  if (deliveryDeadline.getTime() < now.getTime()) return "OVERDUE";
  return status;
}
