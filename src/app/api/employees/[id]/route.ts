import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole, sanitizeEmployeeForRole } from "@/lib/permissions/rbac";
import { updateEmployeeSchema } from "@/lib/validations";
import {
  syncEmployeeToSheets,
  triggerNonBlockingSheetsSync,
} from "@/lib/google-sheets/sync";
import { logActivity } from "@/lib/utils/audit";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      department: true,
      reportingManager: {
        select: { id: true, employeeCode: true, fullName: true, designation: true },
      },
      user: {
        select: { id: true, username: true, email: true, roleCode: true, isActive: true, lastLoginAt: true },
      },
      attendances: { orderBy: { date: "desc" }, take: 30 },
      assignedTasks: { orderBy: { createdAt: "desc" }, take: 25 },
      payslips: { orderBy: [{ year: "desc" }, { month: "desc" }], take: 12 },
      documents: { orderBy: { createdAt: "desc" }, take: 25 },
      salaryProfile: true,
    },
  });

  if (!employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const isAdmin = isAdminRole(session.roleCode);
  const isSelf = session.employeeId === employee.id;
  const isManagerOfEmp =
    session.roleCode === "MANAGER" &&
    session.employeeId &&
    employee.reportingManagerId === session.employeeId;

  if (!isAdmin && !isSelf && !isManagerOfEmp) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const activityLogs = await prisma.activityLog.findMany({
    where: {
      OR: [
        { entityType: "Employee", entityId: employee.id },
        ...(employee.userId ? [{ userId: employee.userId }] : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  const safeEmployee = sanitizeEmployeeForRole(
    employee,
    session.roleCode,
    session.employeeId
  );

  // Also strip salary/payslips if manager viewing non-self without payroll permission
  if (!isAdmin && !isSelf) {
    return NextResponse.json({
      employee: {
        ...safeEmployee,
        payslips: [],
        salaryProfile: null,
      },
      activityLogs,
    });
  }

  return NextResponse.json({ employee: safeEmployee, activityLogs });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;
  const { id } = await context.params;

  const isAdmin = isAdminRole(session.roleCode);
  const isSelf = session.employeeId === id;

  if (!isAdmin && !isSelf) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = updateEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Non-admins can only update permitted personal contact fields
  const updateData = isAdmin
    ? {
        fullName: data.fullName,
        email: data.email?.toLowerCase(),
        phone: data.phone,
        gender: data.gender,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        address: data.address,
        departmentId: data.departmentId,
        designation: data.designation,
        reportingManagerId: data.reportingManagerId,
        employmentType: data.employmentType,
        monthlySalary: data.monthlySalary,
        bankName: data.bankName,
        bankAccountHolder: data.bankAccountHolder,
        bankAccountNumber: data.bankAccountNumber,
        bankRoutingCode: data.bankRoutingCode,
        emergencyContactName: data.emergencyContactName,
        emergencyContactPhone: data.emergencyContactPhone,
        emergencyContactRelation: data.emergencyContactRelation,
        status: data.status,
      }
    : {
        phone: data.phone,
        address: data.address,
        emergencyContactName: data.emergencyContactName,
        emergencyContactPhone: data.emergencyContactPhone,
        emergencyContactRelation: data.emergencyContactRelation,
      };

  const updated = await prisma.employee.update({
    where: { id },
    data: updateData,
    include: { department: true },
  });

  if (isAdmin && data.monthlySalary !== undefined) {
    await prisma.salary.upsert({
      where: { employeeId: id },
      update: { baseMonthlySalary: data.monthlySalary },
      create: { employeeId: id, baseMonthlySalary: data.monthlySalary },
    });
  }

  await logActivity({
    userId: session.userId,
    action: "UPDATE_EMPLOYEE",
    entityType: "Employee",
    entityId: id,
  });

  if (updated.status === "ACTIVE") {
    triggerNonBlockingSheetsSync("employee-update", () =>
      syncEmployeeToSheets(updated.id)
    );
  }

  return NextResponse.json({
    employee: sanitizeEmployeeForRole(updated, session.roleCode, session.employeeId),
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ permission: "employees:write" });
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const employee = await prisma.employee.update({
    where: { id },
    data: { status: "INACTIVE" },
  });

  if (employee.userId) {
    await prisma.user.update({
      where: { id: employee.userId },
      data: { isActive: false },
    });
  }

  await logActivity({
    userId: auth.session.userId,
    action: "DEACTIVATE_EMPLOYEE",
    entityType: "Employee",
    entityId: id,
  });

  return NextResponse.json({ employee });
}
