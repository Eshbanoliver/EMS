-- Migration 001: Complete EMS Core Schema in public schema (non-destructive)

-- Enums
DO $$ BEGIN CREATE TYPE "public"."RoleCode" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'EMPLOYEE', 'TELEMARKETING', 'CUSTOMER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."EmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."EmploymentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ON_LEAVE', 'TERMINATED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'LEAVE', 'HOLIDAY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."LeaveType" AS ENUM ('CASUAL', 'SICK', 'ANNUAL', 'UNPAID'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."TaskPriority" AS ENUM ('HIGH', 'MEDIUM', 'LOW'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."TaskStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'OVERDUE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."TimesheetStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."ScheduleStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."PayrollStatus" AS ENUM ('DRAFT', 'FINALIZED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."ClientStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."OrderStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."PaymentMethod" AS ENUM ('CREDIT_CARD', 'BANK_TRANSFER', 'PAYPAL', 'QR_CODE', 'CASH'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."PaymentStatus" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."FeedbackStatus" AS ENUM ('PENDING', 'RESPONDED', 'URGENT', 'RESOLVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."PriorityLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'FOLLOW_UP', 'INTERESTED', 'NOT_INTERESTED', 'CONVERTED', 'CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'RESOLVED', 'CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."DocumentCategory" AS ENUM ('PERSONAL', 'CERTIFICATES', 'CONTRACTS', 'REPORTS', 'INVOICE', 'RECEIPT', 'OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."StorageProvider" AS ENUM ('SUPABASE', 'LOCAL', 'S3'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "public"."SyncStatus" AS ENUM ('SUCCESS', 'FAILED', 'SKIPPED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Tables
CREATE TABLE IF NOT EXISTS "public"."Role" (
  "id" TEXT NOT NULL,
  "code" "public"."RoleCode" NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Role_code_key" ON "public"."Role"("code");

CREATE TABLE IF NOT EXISTS "public"."Permission" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "module" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Permission_code_key" ON "public"."Permission"("code");

CREATE TABLE IF NOT EXISTS "public"."RolePermission" (
  "roleId" TEXT NOT NULL,
  "permissionId" TEXT NOT NULL,
  CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId", "permissionId"),
  CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."Role"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "public"."Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "public"."User" (
  "id" TEXT NOT NULL,
  "authUserId" UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  "username" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL DEFAULT '',
  "fullName" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "roleCode" "public"."RoleCode" NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastLoginAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "User_authUserId_key" ON "public"."User"("authUserId");
CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "public"."User"("username");
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "public"."User"("email");
CREATE INDEX IF NOT EXISTS "User_roleCode_idx" ON "public"."User"("roleCode");
CREATE INDEX IF NOT EXISTS "User_isActive_idx" ON "public"."User"("isActive");

CREATE TABLE IF NOT EXISTS "public"."Department" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Department_code_key" ON "public"."Department"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "Department_name_key" ON "public"."Department"("name");

CREATE TABLE IF NOT EXISTS "public"."Employee" (
  "id" TEXT NOT NULL,
  "employeeCode" TEXT NOT NULL,
  "userId" TEXT,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "profilePictureUrl" TEXT,
  "gender" TEXT,
  "dateOfBirth" TIMESTAMP(3),
  "address" TEXT,
  "departmentId" TEXT NOT NULL,
  "designation" TEXT NOT NULL,
  "reportingManagerId" TEXT,
  "joiningDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "employmentType" "public"."EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
  "monthlySalary" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "bankName" TEXT,
  "bankAccountHolder" TEXT,
  "bankAccountNumber" TEXT,
  "bankRoutingCode" TEXT,
  "emergencyContactName" TEXT,
  "emergencyContactPhone" TEXT,
  "emergencyContactRelation" TEXT,
  "status" "public"."EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Employee_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "public"."Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Employee_reportingManagerId_fkey" FOREIGN KEY ("reportingManagerId") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_employeeCode_key" ON "public"."Employee"("employeeCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_userId_key" ON "public"."Employee"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_email_key" ON "public"."Employee"("email");
CREATE INDEX IF NOT EXISTS "Employee_departmentId_idx" ON "public"."Employee"("departmentId");
CREATE INDEX IF NOT EXISTS "Employee_reportingManagerId_idx" ON "public"."Employee"("reportingManagerId");
CREATE INDEX IF NOT EXISTS "Employee_status_idx" ON "public"."Employee"("status");

CREATE TABLE IF NOT EXISTS "public"."AttendanceRule" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "isDefault" BOOLEAN NOT NULL DEFAULT true,
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  "officeStartTime" TEXT NOT NULL DEFAULT '09:30',
  "officeEndTime" TEXT NOT NULL DEFAULT '18:00',
  "lateArrivalLimit" TEXT NOT NULL DEFAULT '09:40',
  "halfDayLimit" TEXT NOT NULL DEFAULT '12:00',
  "halfDayHoursThreshold" DOUBLE PRECISION NOT NULL DEFAULT 4.0,
  "minimumWorkingHours" DOUBLE PRECISION NOT NULL DEFAULT 8.0,
  "overtimeStartTime" TEXT NOT NULL DEFAULT '18:00',
  "overtimeRateMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
  "latePenaltyRate" DOUBLE PRECISION NOT NULL DEFAULT 0.1,
  "halfDayPenaltyRate" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  "unpaidLeaveDeductionRate" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "weeklyOffDays" TEXT[] NOT NULL DEFAULT ARRAY['SUNDAY']::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendanceRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceRule_name_key" ON "public"."AttendanceRule"("name");

CREATE TABLE IF NOT EXISTS "public"."Attendance" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "checkInTime" TIMESTAMP(3),
  "checkOutTime" TIMESTAMP(3),
  "breakMinutes" INTEGER NOT NULL DEFAULT 0,
  "workingHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "lateMinutes" INTEGER NOT NULL DEFAULT 0,
  "isFinalized" BOOLEAN NOT NULL DEFAULT false,
  "halfDayApproved" BOOLEAN NOT NULL DEFAULT false,
  "correctedByUserId" TEXT,
  "correctionReason" TEXT,
  "status" "public"."AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Attendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Attendance_correctedByUserId_fkey" FOREIGN KEY ("correctedByUserId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Attendance_employeeId_dateKey_key" ON "public"."Attendance"("employeeId", "dateKey");
CREATE INDEX IF NOT EXISTS "Attendance_dateKey_idx" ON "public"."Attendance"("dateKey");
CREATE INDEX IF NOT EXISTS "Attendance_status_idx" ON "public"."Attendance"("status");

CREATE TABLE IF NOT EXISTS "public"."LeaveRequest" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "leaveType" "public"."LeaveType" NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "daysCount" DOUBLE PRECISION NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "public"."LeaveStatus" NOT NULL DEFAULT 'PENDING',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LeaveRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "LeaveRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "LeaveRequest_employeeId_status_idx" ON "public"."LeaveRequest"("employeeId", "status");

CREATE TABLE IF NOT EXISTS "public"."Holiday" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "description" TEXT,
  "isOptional" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Holiday_dateKey_key" ON "public"."Holiday"("dateKey");

CREATE TABLE IF NOT EXISTS "public"."Task" (
  "id" TEXT NOT NULL,
  "taskCode" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "category" TEXT NOT NULL DEFAULT 'General',
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "assignedToId" TEXT NOT NULL,
  "assignedById" TEXT,
  "createdByUserId" TEXT,
  "priority" "public"."TaskPriority" NOT NULL DEFAULT 'MEDIUM',
  "status" "public"."TaskStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "progress" INTEGER NOT NULL DEFAULT 0,
  "assignedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acceptedAt" TIMESTAMP(3),
  "deliveryDeadline" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  "estimatedHours" DOUBLE PRECISION,
  "managerComments" TEXT,
  "employeeComments" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Task_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Task_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "public"."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Task_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Task_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Task_taskCode_key" ON "public"."Task"("taskCode");
CREATE INDEX IF NOT EXISTS "Task_assignedToId_status_idx" ON "public"."Task"("assignedToId", "status");
CREATE INDEX IF NOT EXISTS "Task_assignedById_idx" ON "public"."Task"("assignedById");
CREATE INDEX IF NOT EXISTS "Task_deliveryDeadline_idx" ON "public"."Task"("deliveryDeadline");

CREATE TABLE IF NOT EXISTS "public"."TaskComment" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "isRevisionRequest" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskComment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TaskComment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TaskComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "TaskComment_taskId_idx" ON "public"."TaskComment"("taskId");

CREATE TABLE IF NOT EXISTS "public"."TaskAttachment" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "storageKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TaskAttachment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "public"."Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TaskAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "TaskAttachment_taskId_idx" ON "public"."TaskAttachment"("taskId");

CREATE TABLE IF NOT EXISTS "public"."Timesheet" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "weekStartDate" TEXT NOT NULL,
  "weekEndDate" TEXT NOT NULL,
  "totalHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "status" "public"."TimesheetStatus" NOT NULL DEFAULT 'DRAFT',
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "managerNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Timesheet_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Timesheet_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Timesheet_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Timesheet_employeeId_weekStartDate_key" ON "public"."Timesheet"("employeeId", "weekStartDate");
CREATE INDEX IF NOT EXISTS "Timesheet_status_idx" ON "public"."Timesheet"("status");

CREATE TABLE IF NOT EXISTS "public"."TimesheetEntry" (
  "id" TEXT NOT NULL,
  "timesheetId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "dateKey" TEXT NOT NULL,
  "checkInTime" TIMESTAMP(3),
  "checkOutTime" TIMESTAMP(3),
  "breakMinutes" INTEGER NOT NULL DEFAULT 0,
  "workingHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "taskSummary" TEXT,
  "attendanceId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TimesheetEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TimesheetEntry_timesheetId_fkey" FOREIGN KEY ("timesheetId") REFERENCES "public"."Timesheet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TimesheetEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TimesheetEntry_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "public"."Attendance"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "TimesheetEntry_attendanceId_key" ON "public"."TimesheetEntry"("attendanceId");
CREATE UNIQUE INDEX IF NOT EXISTS "TimesheetEntry_timesheetId_dateKey_key" ON "public"."TimesheetEntry"("timesheetId", "dateKey");

CREATE TABLE IF NOT EXISTS "public"."WorkSchedule" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "shiftName" TEXT NOT NULL DEFAULT 'Standard Shift',
  "workDate" TEXT NOT NULL,
  "startTime" TEXT NOT NULL,
  "endTime" TEXT NOT NULL,
  "taskTitle" TEXT,
  "category" TEXT NOT NULL DEFAULT 'Shift',
  "priority" "public"."TaskPriority" NOT NULL DEFAULT 'MEDIUM',
  "status" "public"."ScheduleStatus" NOT NULL DEFAULT 'SCHEDULED',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkSchedule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkSchedule_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkSchedule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "WorkSchedule_employeeId_workDate_idx" ON "public"."WorkSchedule"("employeeId", "workDate");
CREATE INDEX IF NOT EXISTS "WorkSchedule_workDate_idx" ON "public"."WorkSchedule"("workDate");

CREATE TABLE IF NOT EXISTS "public"."Salary" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "baseMonthlySalary" DOUBLE PRECISION NOT NULL,
  "hraPercentage" DOUBLE PRECISION NOT NULL DEFAULT 20,
  "allowances" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "latePenaltyRate" DOUBLE PRECISION,
  "halfDayPenaltyRate" DOUBLE PRECISION,
  "overtimeBonusRate" DOUBLE PRECISION,
  "unpaidLeaveRate" DOUBLE PRECISION,
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Salary_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Salary_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Salary_employeeId_key" ON "public"."Salary"("employeeId");

CREATE TABLE IF NOT EXISTS "public"."Payroll" (
  "id" TEXT NOT NULL,
  "month" INTEGER NOT NULL,
  "year" INTEGER NOT NULL,
  "status" "public"."PayrollStatus" NOT NULL DEFAULT 'FINALIZED',
  "generatedById" TEXT NOT NULL,
  "totalEmployees" INTEGER NOT NULL DEFAULT 0,
  "totalGross" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalDeductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalNet" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Payroll_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Payroll_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Payroll_month_year_key" ON "public"."Payroll"("month", "year");

CREATE TABLE IF NOT EXISTS "public"."Payslip" (
  "id" TEXT NOT NULL,
  "payrollId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "month" INTEGER NOT NULL,
  "year" INTEGER NOT NULL,
  "baseSalary" DOUBLE PRECISION NOT NULL,
  "workingDays" INTEGER NOT NULL DEFAULT 30,
  "presentDays" INTEGER NOT NULL DEFAULT 0,
  "lateDays" INTEGER NOT NULL DEFAULT 0,
  "halfDays" INTEGER NOT NULL DEFAULT 0,
  "absentDays" INTEGER NOT NULL DEFAULT 0,
  "unpaidLeaveDays" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "overtimePay" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "latePenalty" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "halfDayDeduction" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "unpaidLeaveDeduction" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "otherDeductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "bonuses" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "netSalary" DOUBLE PRECISION NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Payslip_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "public"."Payroll"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Payslip_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Payslip_employeeId_month_year_key" ON "public"."Payslip"("employeeId", "month", "year");
CREATE INDEX IF NOT EXISTS "Payslip_payrollId_idx" ON "public"."Payslip"("payrollId");

CREATE TABLE IF NOT EXISTS "public"."Client" (
  "id" TEXT NOT NULL,
  "clientCode" TEXT NOT NULL,
  "userId" TEXT,
  "name" TEXT NOT NULL,
  "companyName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "address" TEXT,
  "serviceDetails" TEXT,
  "assignedEmployeeId" TEXT,
  "status" "public"."ClientStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Client_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Client_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Client_assignedEmployeeId_fkey" FOREIGN KEY ("assignedEmployeeId") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Client_clientCode_key" ON "public"."Client"("clientCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Client_userId_key" ON "public"."Client"("userId");
CREATE INDEX IF NOT EXISTS "Client_status_idx" ON "public"."Client"("status");
CREATE INDEX IF NOT EXISTS "Client_assignedEmployeeId_idx" ON "public"."Client"("assignedEmployeeId");

CREATE TABLE IF NOT EXISTS "public"."Order" (
  "id" TEXT NOT NULL,
  "orderCode" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "assignedEmployeeId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "orderValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deliveryDate" TIMESTAMP(3) NOT NULL,
  "status" "public"."OrderStatus" NOT NULL DEFAULT 'PENDING',
  "progress" INTEGER NOT NULL DEFAULT 0,
  "remarks" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Order_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Order_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "public"."Client"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Order_assignedEmployeeId_fkey" FOREIGN KEY ("assignedEmployeeId") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Order_orderCode_key" ON "public"."Order"("orderCode");
CREATE INDEX IF NOT EXISTS "Order_clientId_status_idx" ON "public"."Order"("clientId", "status");
CREATE INDEX IF NOT EXISTS "Order_assignedEmployeeId_idx" ON "public"."Order"("assignedEmployeeId");

CREATE TABLE IF NOT EXISTS "public"."Payment" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "paymentMethod" "public"."PaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
  "status" "public"."PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "dueDate" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "transactionRef" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Payment_orderId_status_idx" ON "public"."Payment"("orderId", "status");

CREATE TABLE IF NOT EXISTS "public"."Feedback" (
  "id" TEXT NOT NULL,
  "clientId" TEXT,
  "orderId" TEXT,
  "customerName" TEXT NOT NULL,
  "customerEmail" TEXT,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "rating" INTEGER NOT NULL DEFAULT 5,
  "priority" "public"."PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
  "assignedEmployeeId" TEXT,
  "response" TEXT,
  "status" "public"."FeedbackStatus" NOT NULL DEFAULT 'PENDING',
  "followUpDate" TIMESTAMP(3),
  "respondedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Feedback_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "public"."Client"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Feedback_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Feedback_assignedEmployeeId_fkey" FOREIGN KEY ("assignedEmployeeId") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Feedback_status_idx" ON "public"."Feedback"("status");

CREATE TABLE IF NOT EXISTS "public"."Lead" (
  "id" TEXT NOT NULL,
  "leadCode" TEXT NOT NULL,
  "customerName" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "source" TEXT NOT NULL DEFAULT 'Direct',
  "assignedToId" TEXT,
  "status" "public"."LeadStatus" NOT NULL DEFAULT 'NEW',
  "estimatedValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "lastContactDate" TIMESTAMP(3),
  "nextFollowUp" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Lead_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Lead_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Lead_leadCode_key" ON "public"."Lead"("leadCode");
CREATE INDEX IF NOT EXISTS "Lead_assignedToId_status_idx" ON "public"."Lead"("assignedToId", "status");

CREATE TABLE IF NOT EXISTS "public"."CallLog" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "callerId" TEXT NOT NULL,
  "outcome" "public"."LeadStatus" NOT NULL,
  "durationMinutes" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "notes" TEXT,
  "calledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CallLog_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CallLog_callerId_fkey" FOREIGN KEY ("callerId") REFERENCES "public"."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "CallLog_leadId_idx" ON "public"."CallLog"("leadId");
CREATE INDEX IF NOT EXISTS "CallLog_callerId_calledAt_idx" ON "public"."CallLog"("callerId", "calledAt");

CREATE TABLE IF NOT EXISTS "public"."Reminder" (
  "id" TEXT NOT NULL,
  "leadId" TEXT,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "remindAt" TIMESTAMP(3) NOT NULL,
  "priority" "public"."PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
  "isCompleted" BOOLEAN NOT NULL DEFAULT false,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Reminder_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Reminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Reminder_userId_isCompleted_remindAt_idx" ON "public"."Reminder"("userId", "isCompleted", "remindAt");

CREATE TABLE IF NOT EXISTS "public"."SupportTicket" (
  "id" TEXT NOT NULL,
  "ticketCode" TEXT NOT NULL,
  "clientId" TEXT,
  "leadId" TEXT,
  "createdByUserId" TEXT NOT NULL,
  "assignedToId" TEXT,
  "subject" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'general',
  "priority" "public"."PriorityLevel" NOT NULL DEFAULT 'MEDIUM',
  "status" "public"."TicketStatus" NOT NULL DEFAULT 'OPEN',
  "preferredCallTime" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupportTicket_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "public"."Client"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "SupportTicket_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "SupportTicket_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupportTicket_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_ticketCode_key" ON "public"."SupportTicket"("ticketCode");
CREATE INDEX IF NOT EXISTS "SupportTicket_status_idx" ON "public"."SupportTicket"("status");
CREATE INDEX IF NOT EXISTS "SupportTicket_createdByUserId_idx" ON "public"."SupportTicket"("createdByUserId");
CREATE INDEX IF NOT EXISTS "SupportTicket_assignedToId_idx" ON "public"."SupportTicket"("assignedToId");

CREATE TABLE IF NOT EXISTS "public"."TicketMessage" (
  "id" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "isInternalNote" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TicketMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "public"."SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TicketMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "TicketMessage_ticketId_idx" ON "public"."TicketMessage"("ticketId");

CREATE TABLE IF NOT EXISTS "public"."Document" (
  "id" TEXT NOT NULL,
  "documentCode" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "employeeId" TEXT,
  "clientId" TEXT,
  "fileName" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSizeBytes" INTEGER NOT NULL,
  "storageProvider" "public"."StorageProvider" NOT NULL DEFAULT 'SUPABASE',
  "storageBucket" TEXT NOT NULL DEFAULT 'ems-documents',
  "storageKey" TEXT NOT NULL,
  "category" "public"."DocumentCategory" NOT NULL DEFAULT 'OTHER',
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Document_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Document_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Document_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Document_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "public"."Client"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Document_documentCode_key" ON "public"."Document"("documentCode");
CREATE INDEX IF NOT EXISTS "Document_ownerId_category_idx" ON "public"."Document"("ownerId", "category");

CREATE TABLE IF NOT EXISTS "public"."Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'info',
  "link" TEXT,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_idx" ON "public"."Notification"("userId", "isRead");

CREATE TABLE IF NOT EXISTS "public"."ActivityLog" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "details" JSONB,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ActivityLog_entityType_entityId_idx" ON "public"."ActivityLog"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "ActivityLog_createdAt_idx" ON "public"."ActivityLog"("createdAt");

CREATE TABLE IF NOT EXISTS "public"."SystemSetting" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'general',
  "description" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SystemSetting_key_key" ON "public"."SystemSetting"("key");

CREATE TABLE IF NOT EXISTS "public"."GoogleSheetsSyncLog" (
  "id" TEXT NOT NULL,
  "syncType" TEXT NOT NULL,
  "status" "public"."SyncStatus" NOT NULL,
  "recordsSynced" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "triggeredByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoogleSheetsSyncLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GoogleSheetsSyncLog_triggeredByUserId_fkey" FOREIGN KEY ("triggeredByUserId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "GoogleSheetsSyncLog_status_createdAt_idx" ON "public"."GoogleSheetsSyncLog"("status", "createdAt");
