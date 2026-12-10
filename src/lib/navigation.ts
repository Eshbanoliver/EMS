import type { RoleCode } from "@prisma/client";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export const ROLE_NAVIGATION: Record<RoleCode, NavItem[]> = {
  SUPER_ADMIN: [
    { label: "Admin Dashboard", href: "/admin", icon: "LayoutDashboard" },
    { label: "Employee Management", href: "/admin/employees", icon: "Users" },
    { label: "Task Management", href: "/admin/tasks", icon: "CheckSquare" },
    { label: "Attendance Tracking", href: "/admin/attendance", icon: "CalendarCheck" },
    { label: "User Management", href: "/admin/users", icon: "UserCog" },
    { label: "Attendance Calculator", href: "/admin/attendance-calculator", icon: "Calculator" },
    { label: "Salary Calculator", href: "/admin/salary-calculator", icon: "Banknote" },
    { label: "Client Management", href: "/admin/clients", icon: "Briefcase" },
    { label: "Order Management", href: "/admin/orders", icon: "ShoppingBag" },
    { label: "Customer Feedback", href: "/admin/feedback", icon: "MessageSquareHeart" },
    { label: "Work Updates Monitoring", href: "/admin/work-updates", icon: "Activity" },
    { label: "Reports & Analytics", href: "/admin/reports", icon: "BarChart3" },
    { label: "System Settings", href: "/admin/settings", icon: "Settings" },
  ],
  ADMIN: [],
  MANAGER: [
    { label: "Manager Dashboard", href: "/manager", icon: "LayoutDashboard" },
    { label: "Staff Management", href: "/manager/staff", icon: "Users" },
    { label: "Attendance Calculator", href: "/manager/attendance-calculator", icon: "Calculator" },
    { label: "Performance Reports", href: "/manager/performance", icon: "TrendingUp" },
    { label: "Work Scheduling", href: "/manager/scheduling", icon: "CalendarDays" },
    { label: "Task Management", href: "/manager/tasks", icon: "CheckSquare" },
    { label: "Work Updates", href: "/manager/work-updates", icon: "Activity" },
    { label: "Team Reports", href: "/manager/reports", icon: "BarChart3" },
  ],
  EMPLOYEE: [
    { label: "Employee Dashboard", href: "/employee", icon: "LayoutDashboard" },
    { label: "My Attendance", href: "/employee/attendance", icon: "CalendarCheck" },
    { label: "Attendance Calculator", href: "/employee/attendance-calculator", icon: "Calculator" },
    { label: "Timesheet", href: "/employee/timesheet", icon: "Clock" },
    { label: "My Tasks", href: "/employee/tasks", icon: "CheckSquare" },
    { label: "Customer Service", href: "/employee/customer-service", icon: "Headset" },
    { label: "Documents", href: "/employee/documents", icon: "FileText" },
    { label: "My Profile", href: "/employee/profile", icon: "User" },
  ],
  TELEMARKETING: [
    { label: "Telemarketing Dashboard", href: "/telemarketing", icon: "LayoutDashboard" },
    { label: "Assigned Leads", href: "/telemarketing/leads", icon: "Contact" },
    { label: "Call Status Management", href: "/telemarketing/call-status", icon: "PhoneCall" },
    { label: "Tasks & Reminders", href: "/telemarketing/tasks-reminders", icon: "BellRing" },
    { label: "Performance Metrics", href: "/telemarketing/metrics", icon: "LineChart" },
    { label: "Support Integration", href: "/telemarketing/support", icon: "Headset" },
  ],
  CUSTOMER: [
    { label: "Customer Dashboard", href: "/customer", icon: "LayoutDashboard" },
    { label: "Profile Management", href: "/customer/profile", icon: "UserCheck" },
    { label: "Support System", href: "/customer/support", icon: "LifeBuoy" },
    { label: "Billing Information", href: "/customer/billing", icon: "Receipt" },
  ],
};

ROLE_NAVIGATION.ADMIN = ROLE_NAVIGATION.SUPER_ADMIN;

export function getNavForRole(roleCode: RoleCode): NavItem[] {
  return ROLE_NAVIGATION[roleCode] || [];
}
