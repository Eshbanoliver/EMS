import { z } from "zod";

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
  roleHint: z
    .enum([
      "SUPER_ADMIN",
      "ADMIN",
      "MANAGER",
      "EMPLOYEE",
      "TELEMARKETING",
      "CUSTOMER",
      "",
    ])
    .optional(),
});

export const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z.string().trim().optional().nullable(),
  gender: z.string().trim().optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  departmentId: z.string().min(1, "Department is required"),
  designation: z.string().trim().min(2, "Designation is required"),
  reportingManagerId: z.string().optional().nullable(),
  joiningDate: z.string().optional(),
  employmentType: z
    .enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"])
    .default("FULL_TIME"),
  monthlySalary: z.coerce.number().min(0, "Salary must be non-negative"),
  bankName: z.string().trim().optional().nullable(),
  bankAccountHolder: z.string().trim().optional().nullable(),
  bankAccountNumber: z.string().trim().optional().nullable(),
  bankRoutingCode: z.string().trim().optional().nullable(),
  emergencyContactName: z.string().trim().optional().nullable(),
  emergencyContactPhone: z.string().trim().optional().nullable(),
  emergencyContactRelation: z.string().trim().optional().nullable(),
  status: z
    .enum([
      "PENDING_APPROVAL",
      "ACTIVE",
      "INACTIVE",
      "ON_LEAVE",
      "TERMINATED",
      "REJECTED",
    ])
    .default("ACTIVE"),
  createLoginAccount: z.boolean().optional().default(false),
  username: z.string().trim().optional(),
  password: z.string().min(6).optional(),
  roleCode: z
    .enum(["ADMIN", "MANAGER", "EMPLOYEE", "TELEMARKETING"])
    .optional()
    .default("EMPLOYEE"),
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const registerEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
  email: z.string().trim().email("Please enter a valid work or personal email"),
  phone: z.string().trim().min(7, "Phone number is required").optional().nullable(),
  gender: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  departmentId: z.string().min(1, "Please select a department"),
  designation: z.string().trim().min(2, "Designation is required"),
  joiningDate: z.string().optional(),
  employmentType: z
    .enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"])
    .optional()
    .default("FULL_TIME"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Za-z]/, "Password must include at least one letter")
    .regex(/[0-9]/, "Password must include at least one number"),
});

export const approveEmployeeSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  joiningDate: z.string().optional(),
  monthlySalary: z.coerce.number().min(0).optional(),
  departmentId: z.string().optional(),
  designation: z.string().trim().min(2).optional(),
  reportingManagerId: z.string().optional().nullable(),
  note: z.string().trim().optional(),
});

export const createUserSchema = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 chars"),
  email: z.string().trim().email("Valid email is required"),
  fullName: z.string().trim().min(2, "Full name is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  roleCode: z.enum([
    "SUPER_ADMIN",
    "ADMIN",
    "MANAGER",
    "EMPLOYEE",
    "TELEMARKETING",
    "CUSTOMER",
  ]),
  isActive: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).optional(),
  email: z.string().trim().email().optional(),
  roleCode: z
    .enum([
      "SUPER_ADMIN",
      "ADMIN",
      "MANAGER",
      "EMPLOYEE",
      "TELEMARKETING",
      "CUSTOMER",
    ])
    .optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Task title is required"),
  description: z.string().trim().optional().nullable(),
  category: z.string().trim().default("General"),
  tags: z.array(z.string()).default([]),
  assignedToId: z.string().min(1, "Assigned employee is required"),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  deliveryDeadline: z.string().min(1, "Delivery deadline is required"),
  estimatedHours: z.coerce.number().min(0).optional().nullable(),
  managerComments: z.string().trim().optional().nullable(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).optional(),
  description: z.string().trim().optional().nullable(),
  category: z.string().trim().optional(),
  tags: z.array(z.string()).optional(),
  assignedToId: z.string().optional(),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]).optional(),
  status: z
    .enum([
      "NOT_STARTED",
      "PENDING",
      "ACCEPTED",
      "IN_PROGRESS",
      "UNDER_REVIEW",
      "COMPLETED",
      "OVERDUE",
    ])
    .optional(),
  progress: z.coerce.number().int().min(0).max(100).optional(),
  deliveryDeadline: z.string().optional(),
  managerComments: z.string().trim().optional().nullable(),
  employeeComments: z.string().trim().optional().nullable(),
  action: z
    .enum([
      "ACCEPT",
      "SUBMIT",
      "APPROVE",
      "REQUEST_REVISION",
      "UPDATE_PROGRESS",
    ])
    .optional(),
});

export const attendanceRuleSchema = z.object({
  timezone: z.string().default("Asia/Kolkata"),
  officeStartTime: z.string().regex(/^\d{2}:\d{2}$/),
  officeEndTime: z.string().regex(/^\d{2}:\d{2}$/),
  lateArrivalLimit: z.string().regex(/^\d{2}:\d{2}$/),
  halfDayLimit: z.string().regex(/^\d{2}:\d{2}$/),
  halfDayHoursThreshold: z.coerce.number().min(0.5).max(12).optional().default(4),
  minimumWorkingHours: z.coerce.number().min(1).max(24),
  overtimeStartTime: z.string().regex(/^\d{2}:\d{2}$/),
  overtimeRateMultiplier: z.coerce.number().min(0).max(5),
  latePenaltyRate: z.coerce.number().min(0).max(1),
  halfDayPenaltyRate: z.coerce.number().min(0).max(1),
  unpaidLeaveDeductionRate: z.coerce.number().min(0).max(2),
  weeklyOffDays: z.array(z.string()).min(1),
});

export const attendanceCorrectionSchema = z.object({
  attendanceId: z.string().optional(),
  employeeId: z.string().min(1),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["PRESENT", "LATE", "HALF_DAY", "ABSENT", "LEAVE", "HOLIDAY"]),
  checkInTime: z.string().datetime().nullable().optional(),
  checkOutTime: z.string().datetime().nullable().optional(),
  breakMinutes: z.coerce.number().int().min(0).max(480).optional().default(0),
  halfDayApproved: z.boolean().optional(),
  isFinalized: z.boolean().optional().default(true),
  correctionReason: z.string().trim().min(3, "Correction reason is required"),
  notes: z.string().trim().optional(),
});

export const leaveRequestSchema = z.object({
  leaveType: z.enum(["CASUAL", "SICK", "ANNUAL", "UNPAID"]),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  daysCount: z.coerce.number().min(0.5),
  reason: z.string().trim().min(3, "Reason is required"),
});

export const scheduleSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  shiftName: z.string().trim().default("Standard Shift"),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  taskTitle: z.string().trim().optional().nullable(),
  category: z.string().trim().default("Shift"),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  notes: z.string().trim().optional().nullable(),
});

export const timesheetEntrySchema = z.object({
  weekStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entries: z.array(
    z.object({
      dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      breakMinutes: z.coerce.number().int().min(0).max(480).default(0),
      workingHours: z.coerce.number().min(0).max(24),
      overtimeHours: z.coerce.number().min(0).max(16).default(0),
      taskSummary: z.string().trim().optional().nullable(),
    })
  ),
  submit: z.boolean().optional().default(false),
});

export const payrollGenerateSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  workingDaysInMonth: z.coerce.number().int().min(1).max(31).default(30),
});

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  companyName: z.string().trim().min(2, "Company name is required"),
  email: z.string().trim().email("Valid email required"),
  phone: z.string().trim().min(4, "Phone is required"),
  address: z.string().trim().optional().nullable(),
  serviceDetails: z.string().trim().optional().nullable(),
  assignedEmployeeId: z.string().optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE"),
  notes: z.string().trim().optional().nullable(),
});

export const orderSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  assignedEmployeeId: z.string().optional().nullable(),
  title: z.string().trim().min(2, "Order title is required"),
  description: z.string().trim().optional().nullable(),
  orderValue: z.coerce.number().min(0),
  deliveryDate: z.string().min(1, "Delivery date is required"),
  status: z
    .enum(["PENDING", "IN_PROGRESS", "COMPLETED", "OVERDUE", "CANCELLED"])
    .default("PENDING"),
  progress: z.coerce.number().int().min(0).max(100).default(0),
  remarks: z.string().trim().optional().nullable(),
});

export const paymentSchema = z.object({
  orderId: z.string().min(1),
  amount: z.coerce.number().positive(),
  paymentMethod: z
    .enum(["CREDIT_CARD", "BANK_TRANSFER", "PAYPAL", "QR_CODE", "CASH"])
    .default("BANK_TRANSFER"),
  status: z
    .enum(["PENDING", "PARTIAL", "PAID", "OVERDUE", "CANCELLED"])
    .default("PAID"),
  transactionRef: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const feedbackSchema = z.object({
  clientId: z.string().optional().nullable(),
  orderId: z.string().optional().nullable(),
  customerName: z.string().trim().min(2),
  customerEmail: z.string().trim().email().optional().nullable(),
  category: z.string().trim().min(2),
  description: z.string().trim().min(5),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  assignedEmployeeId: z.string().optional().nullable(),
});

export const leadSchema = z.object({
  customerName: z.string().trim().min(2),
  company: z.string().trim().min(1),
  phone: z.string().trim().min(4),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  source: z.string().trim().default("Direct"),
  assignedToId: z.string().optional().nullable(),
  status: z
    .enum([
      "NEW",
      "CONTACTED",
      "FOLLOW_UP",
      "INTERESTED",
      "NOT_INTERESTED",
      "CONVERTED",
      "CLOSED",
    ])
    .default("NEW"),
  estimatedValue: z.coerce.number().min(0).default(0),
  nextFollowUp: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const callLogSchema = z.object({
  leadId: z.string().min(1),
  outcome: z.enum([
    "NEW",
    "CONTACTED",
    "FOLLOW_UP",
    "INTERESTED",
    "NOT_INTERESTED",
    "CONVERTED",
    "CLOSED",
  ]),
  durationMinutes: z.coerce.number().min(0).default(0),
  notes: z.string().trim().optional().nullable(),
  nextFollowUp: z.string().optional().nullable(),
});

export const reminderSchema = z.object({
  leadId: z.string().optional().nullable(),
  title: z.string().trim().min(2),
  description: z.string().trim().optional().nullable(),
  remindAt: z.string().min(1),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
});

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(3),
  description: z.string().trim().min(5),
  category: z.string().trim().default("general"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  clientId: z.string().optional().nullable(),
  leadId: z.string().optional().nullable(),
  assignedToId: z.string().optional().nullable(),
  preferredCallTime: z.string().optional().nullable(),
});

export const ticketMessageSchema = z.object({
  message: z.string().trim().min(1),
  isInternalNote: z.boolean().optional().default(false),
});
