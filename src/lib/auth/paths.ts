import type { RoleCode } from "@prisma/client";

export function getRoleDashboardPath(roleCode: RoleCode): string {
  switch (roleCode) {
    case "SUPER_ADMIN":
    case "ADMIN":
      return "/admin";
    case "MANAGER":
      return "/manager";
    case "EMPLOYEE":
      return "/employee";
    case "TELEMARKETING":
      return "/telemarketing";
    case "CUSTOMER":
      return "/customer";
    default:
      return "/login";
  }
}
