import type { RoleCode } from "@prisma/client";

export type PermissionCode =
  | "dashboard:admin"
  | "dashboard:manager"
  | "dashboard:employee"
  | "dashboard:telemarketing"
  | "dashboard:customer"
  | "employees:read_all"
  | "employees:read_team"
  | "employees:write"
  | "employees:bank_read"
  | "users:manage"
  | "tasks:read_all"
  | "tasks:read_team"
  | "tasks:read_self"
  | "tasks:create"
  | "tasks:update_any"
  | "tasks:update_self"
  | "tasks:approve"
  | "attendance:read_all"
  | "attendance:read_team"
  | "attendance:self"
  | "attendance:configure"
  | "timesheets:read_all"
  | "timesheets:approve"
  | "timesheets:self"
  | "schedules:read_all"
  | "schedules:manage"
  | "schedules:self"
  | "payroll:read_all"
  | "payroll:manage"
  | "payroll:self"
  | "clients:read"
  | "clients:write"
  | "orders:read_all"
  | "orders:write"
  | "orders:self"
  | "feedback:read_all"
  | "feedback:respond"
  | "feedback:create"
  | "leads:read_all"
  | "leads:manage_self"
  | "support:read_all"
  | "support:manage"
  | "support:self"
  | "documents:read_all"
  | "documents:self"
  | "reports:all"
  | "reports:team"
  | "settings:manage";

const ALL_PERMISSIONS: PermissionCode[] = [
  "dashboard:admin",
  "dashboard:manager",
  "dashboard:employee",
  "dashboard:telemarketing",
  "dashboard:customer",
  "employees:read_all",
  "employees:read_team",
  "employees:write",
  "employees:bank_read",
  "users:manage",
  "tasks:read_all",
  "tasks:read_team",
  "tasks:read_self",
  "tasks:create",
  "tasks:update_any",
  "tasks:update_self",
  "tasks:approve",
  "attendance:read_all",
  "attendance:read_team",
  "attendance:self",
  "attendance:configure",
  "timesheets:read_all",
  "timesheets:approve",
  "timesheets:self",
  "schedules:read_all",
  "schedules:manage",
  "schedules:self",
  "payroll:read_all",
  "payroll:manage",
  "payroll:self",
  "clients:read",
  "clients:write",
  "orders:read_all",
  "orders:write",
  "orders:self",
  "feedback:read_all",
  "feedback:respond",
  "feedback:create",
  "leads:read_all",
  "leads:manage_self",
  "support:read_all",
  "support:manage",
  "support:self",
  "documents:read_all",
  "documents:self",
  "reports:all",
  "reports:team",
  "settings:manage",
];

export const ROLE_PERMISSIONS: Record<RoleCode, PermissionCode[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  ADMIN: ALL_PERMISSIONS,
  MANAGER: [
    "dashboard:manager",
    "employees:read_team",
    "tasks:read_team",
    "tasks:create",
    "tasks:update_any",
    "tasks:approve",
    "attendance:read_team",
    "attendance:self",
    "timesheets:approve",
    "timesheets:self",
    "schedules:manage",
    "schedules:self",
    "clients:read",
    "orders:read_all",
    "orders:write",
    "feedback:read_all",
    "feedback:respond",
    "leads:read_all",
    "support:manage",
    "documents:self",
    "reports:team",
  ],
  EMPLOYEE: [
    "dashboard:employee",
    "tasks:read_self",
    "tasks:update_self",
    "attendance:self",
    "timesheets:self",
    "schedules:self",
    "payroll:self",
    "orders:self",
    "support:self",
    "documents:self",
  ],
  TELEMARKETING: [
    "dashboard:telemarketing",
    "attendance:self",
    "timesheets:self",
    "schedules:self",
    "payroll:self",
    "leads:manage_self",
    "support:manage",
    "feedback:read_all",
    "documents:self",
  ],
  CUSTOMER: [
    "dashboard:customer",
    "orders:self",
    "feedback:create",
    "support:self",
    "documents:self",
  ],
};

export function hasPermission(
  roleCode: RoleCode,
  permission: PermissionCode
): boolean {
  return ROLE_PERMISSIONS[roleCode]?.includes(permission) ?? false;
}

export function isAdminRole(roleCode: RoleCode): boolean {
  return roleCode === "SUPER_ADMIN" || roleCode === "ADMIN";
}

export function canAccessPath(roleCode: RoleCode, pathname: string): boolean {
  if (pathname.startsWith("/admin")) {
    return isAdminRole(roleCode);
  }
  if (pathname.startsWith("/manager")) {
    return roleCode === "MANAGER" || isAdminRole(roleCode);
  }
  if (pathname.startsWith("/employee")) {
    return roleCode === "EMPLOYEE";
  }
  if (pathname.startsWith("/telemarketing")) {
    return roleCode === "TELEMARKETING";
  }
  if (pathname.startsWith("/customer")) {
    return roleCode === "CUSTOMER";
  }
  return true;
}

export function sanitizeEmployeeForRole<
  T extends {
    id: string;
    bankName?: string | null;
    bankAccountHolder?: string | null;
    bankAccountNumber?: string | null;
    bankRoutingCode?: string | null;
    monthlySalary?: number;
  }
>(employee: T, viewerRole: RoleCode, viewerEmployeeId?: string | null): T {
  if (isAdminRole(viewerRole)) {
    return employee;
  }
  const isSelf = viewerEmployeeId && employee.id === viewerEmployeeId;
  return {
    ...employee,
    bankName: null,
    bankAccountHolder: null,
    bankAccountNumber: null,
    bankRoutingCode: null,
    monthlySalary: isSelf ? employee.monthlySalary : 0,
  };
}
