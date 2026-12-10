import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole, sanitizeEmployeeForRole } from "@/lib/permissions/rbac";
import { createEmployeeSchema } from "@/lib/validations";
import { hashPassword } from "@/lib/auth/password";
import { generateNextEmployeeCode } from "@/lib/employees/code";
import { ensureSupabaseAuthUser } from "@/lib/supabase/auth-sync";
import {
  syncEmployeeToSheets,
  triggerNonBlockingSheetsSync,
} from "@/lib/google-sheets/sync";
import { logActivity } from "@/lib/utils/audit";
import { toCsvString } from "@/lib/exports/export";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const sp = request.nextUrl.searchParams;
  const search = sp.get("search")?.trim() || "";
  const departmentId = sp.get("departmentId") || "";
  const designation = sp.get("designation")?.trim() || "";
  const status = sp.get("status") || "";
  const format = sp.get("format") || "";
  const page = Math.max(1, Number(sp.get("page") || "1"));
  const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize") || "15")));

  const where: Prisma.EmployeeWhereInput = {};

  if (!isAdminRole(session.roleCode)) {
    if (session.roleCode === "MANAGER" && session.employeeId) {
      where.OR = [
        { reportingManagerId: session.employeeId },
        { id: session.employeeId },
      ];
    } else if (session.employeeId) {
      where.id = session.employeeId;
    } else {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  if (search) {
    where.AND = [
      {
        OR: [
          { employeeCode: { contains: search, mode: "insensitive" } },
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { designation: { contains: search, mode: "insensitive" } },
        ],
      },
    ];
  }
  if (departmentId) where.departmentId = departmentId;
  if (designation) {
    where.designation = { contains: designation, mode: "insensitive" };
  }
  if (status) {
    where.status = status as Prisma.EnumEmploymentStatusFilter["equals"];
  }

  const [total, rows] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.employee.findMany({
      where,
      include: {
        department: { select: { id: true, name: true, code: true } },
        reportingManager: { select: { id: true, fullName: true, employeeCode: true } },
        user: {
          select: {
            id: true,
            username: true,
            roleCode: true,
            isActive: true,
            emailVerifiedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      ...(format === "csv"
        ? {}
        : { skip: (page - 1) * pageSize, take: pageSize }),
    }),
  ]);

  const sanitized = rows.map((emp) =>
    sanitizeEmployeeForRole(emp, session.roleCode, session.employeeId)
  );

  if (format === "csv") {
    const csv = toCsvString(
      ["Employee ID", "Full Name", "Email", "Phone", "Department", "Designation", "Type", "Status", "Joining Date"],
      sanitized.map((e) => [
        e.employeeCode,
        e.fullName,
        e.email,
        e.phone || "",
        e.department.name,
        e.designation,
        e.employmentType,
        e.status,
        e.joiningDate.toISOString().slice(0, 10),
      ])
    );
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="employees.csv"',
      },
    });
  }

  return NextResponse.json({
    employees: sanitized,
    pagination: {
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ permission: "employees:write" });
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = createEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid employee payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existingEmail = await prisma.employee.findUnique({
      where: { email: data.email.toLowerCase() },
    });
    if (existingEmail) {
      return NextResponse.json(
        { error: "An employee with this email already exists" },
        { status: 409 }
      );
    }

    let precreatedAuthUserId: string | null = null;
    if (data.createLoginAccount) {
      const roleCode = data.roleCode || "EMPLOYEE";
      precreatedAuthUserId = await ensureSupabaseAuthUser({
        email: data.email.toLowerCase(),
        password: data.password || "Welcome@123",
        fullName: data.fullName,
        roleCode,
        isActive: data.status === "ACTIVE",
      });
    }

    const employee = await prisma.$transaction(async (tx) => {
      const employeeCode = await generateNextEmployeeCode(tx);

      let userId: string | null = null;
      if (data.createLoginAccount) {
        const username =
          data.username?.trim() ||
          data.email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "");
        const roleCode = data.roleCode || "EMPLOYEE";
        const role = await tx.role.findUnique({ where: { code: roleCode } });
        if (!role) {
          throw new Error(`Role ${roleCode} is not configured`);
        }
        const passwordHash = await hashPassword(data.password || "Welcome@123");
        const createdUser = await tx.user.create({
          data: {
            authUserId: precreatedAuthUserId,
            username,
            email: data.email.toLowerCase(),
            fullName: data.fullName,
            passwordHash,
            roleId: role.id,
            roleCode,
            isActive: data.status === "ACTIVE",
          },
        });
        userId = createdUser.id;
      }

      const created = await tx.employee.create({
        data: {
          employeeCode,
          userId,
          fullName: data.fullName,
          email: data.email.toLowerCase(),
          phone: data.phone || null,
          gender: data.gender || null,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
          address: data.address || null,
          departmentId: data.departmentId,
          designation: data.designation,
          reportingManagerId: data.reportingManagerId || null,
          joiningDate: data.joiningDate ? new Date(data.joiningDate) : new Date(),
          employmentType: data.employmentType,
          monthlySalary: data.monthlySalary,
          bankName: data.bankName || null,
          bankAccountHolder: data.bankAccountHolder || null,
          bankAccountNumber: data.bankAccountNumber || null,
          bankRoutingCode: data.bankRoutingCode || null,
          emergencyContactName: data.emergencyContactName || null,
          emergencyContactPhone: data.emergencyContactPhone || null,
          emergencyContactRelation: data.emergencyContactRelation || null,
          status: data.status,
        },
        include: {
          department: true,
        },
      });

      await tx.salary.create({
        data: {
          employeeId: created.id,
          baseMonthlySalary: data.monthlySalary,
        },
      });

      return created;
    });

    await logActivity({
      userId: auth.session.userId,
      action: "CREATE_EMPLOYEE",
      entityType: "Employee",
      entityId: employee.id,
      details: { employeeCode: employee.employeeCode, fullName: employee.fullName },
    });

    if (employee.status === "ACTIVE") {
      triggerNonBlockingSheetsSync("employee-create", () =>
        syncEmployeeToSheets(employee.id)
      );
    }

    return NextResponse.json({ employee }, { status: 201 });
  } catch (error) {
    console.error("Create employee error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create employee" },
      { status: 500 }
    );
  }
}
