import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { approveEmployeeSchema } from "@/lib/validations";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  syncEmployeeToSheets,
  triggerNonBlockingSheetsSync,
} from "@/lib/google-sheets/sync";
import { logActivity } from "@/lib/utils/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth({ roles: ["SUPER_ADMIN", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = approveEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid approval payload" },
      { status: 400 }
    );
  }

  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, authUserId: true, roleCode: true } },
      department: { select: { id: true, name: true } },
    },
  });

  if (!employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const data = parsed.data;
  const targetStatus = data.action === "APPROVE" ? "ACTIVE" : "REJECTED";
  const targetUserActive = data.action === "APPROVE";

  const updated = await prisma.$transaction(async (tx) => {
    const updatedEmp = await tx.employee.update({
      where: { id },
      data: {
        status: targetStatus,
        ...(data.joiningDate
          ? { joiningDate: new Date(`${data.joiningDate}T00:00:00.000Z`) }
          : {}),
        ...(data.monthlySalary !== undefined
          ? { monthlySalary: data.monthlySalary }
          : {}),
        ...(data.departmentId ? { departmentId: data.departmentId } : {}),
        ...(data.designation ? { designation: data.designation } : {}),
        ...(data.reportingManagerId !== undefined
          ? { reportingManagerId: data.reportingManagerId || null }
          : {}),
      },
      include: {
        department: { select: { id: true, name: true, code: true } },
      },
    });

    if (data.monthlySalary !== undefined) {
      await tx.salary.upsert({
        where: { employeeId: id },
        update: { baseMonthlySalary: data.monthlySalary },
        create: { employeeId: id, baseMonthlySalary: data.monthlySalary },
      });
    }

    if (employee.user?.id) {
      await tx.user.update({
        where: { id: employee.user.id },
        data: { isActive: targetUserActive },
      });

      await tx.notification.create({
        data: {
          userId: employee.user.id,
          title:
            data.action === "APPROVE"
              ? "Employee Registration Approved"
              : "Employee Registration Declined",
          message:
            data.action === "APPROVE"
              ? `Welcome to EMS! Your Employee ID is ${updatedEmp.employeeCode}. You may now sign in.`
              : data.note || "Your registration was declined by the administrator.",
          type: data.action === "APPROVE" ? "success" : "danger",
          link: data.action === "APPROVE" ? "/employee" : "/login",
        },
      });
    }

    return updatedEmp;
  });

  if (employee.user?.authUserId) {
    try {
      const supabaseAdmin = getSupabaseAdminClient();
      await supabaseAdmin.auth.admin.updateUserById(employee.user.authUserId, {
        ban_duration: targetUserActive ? "none" : "876000h",
        app_metadata: {
          roleCode: employee.user.roleCode,
          approvalStatus: targetStatus,
          emsUserId: employee.user.id,
          employeeId: updated.id,
        },
      });
    } catch (err) {
      console.error("Failed to sync Supabase Auth approval metadata:", err);
    }
  }

  await logActivity({
    userId: auth.session.userId,
    action: data.action === "APPROVE" ? "APPROVE_EMPLOYEE" : "REJECT_EMPLOYEE",
    entityType: "Employee",
    entityId: updated.id,
    details: {
      employeeCode: updated.employeeCode,
      status: updated.status,
      note: data.note || null,
    },
  });

  if (data.action === "APPROVE") {
    triggerNonBlockingSheetsSync("employee-approve", () =>
      syncEmployeeToSheets(updated.id)
    );
  }

  return NextResponse.json({ employee: updated });
}
