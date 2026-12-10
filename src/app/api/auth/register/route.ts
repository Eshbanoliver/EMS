import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { hashPassword } from "@/lib/auth/password";
import { checkLoginRateLimit } from "@/lib/auth/rate-limit";
import { registerEmployeeSchema } from "@/lib/validations";
import { generateNextEmployeeCode } from "@/lib/employees/code";
import { getDateKeyInTz, DEFAULT_TIMEZONE } from "@/lib/calculations/attendance";
import { logActivity } from "@/lib/utils/audit";

export async function GET() {
  const departments = await prisma.department.findMany({
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ departments });
}

export async function POST(request: NextRequest) {
  let createdAuthUserId: string | null = null;

  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

    const rate = checkLoginRateLimit(`register:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many registration attempts. Try again in ${rate.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = registerEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase().trim();

    const [existingUser, existingEmployee, department, employeeRole] =
      await Promise.all([
        prisma.user.findUnique({ where: { email: normalizedEmail } }),
        prisma.employee.findUnique({ where: { email: normalizedEmail } }),
        prisma.department.findUnique({ where: { id: data.departmentId } }),
        prisma.role.findUnique({ where: { code: "EMPLOYEE" } }),
      ]);

    if (existingUser || existingEmployee) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }
    if (!department) {
      return NextResponse.json(
        { error: "Selected department does not exist" },
        { status: 400 }
      );
    }
    if (!employeeRole) {
      return NextResponse.json(
        { error: "EMPLOYEE role is not configured" },
        { status: 500 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      request.nextUrl.origin ||
      "http://localhost:3000";

    const supabase = await createSupabaseServerClient();
    const { data: signUpData, error: signUpError } =
      await supabase.auth.signUp({
        email: normalizedEmail,
        password: data.password,
        options: {
          emailRedirectTo: `${origin}/auth/confirm?next=/login?verified=1`,
          data: {
            fullName: data.fullName,
          },
        },
      });

    if (signUpError || !signUpData.user) {
      const msg = signUpError?.message || "Failed to register with Supabase Auth";
      const status = msg.toLowerCase().includes("already") ? 409 : 400;
      return NextResponse.json({ error: msg }, { status });
    }

    createdAuthUserId = signUpData.user.id;
    const emailVerifiedAt = signUpData.user.email_confirmed_at
      ? new Date(signUpData.user.email_confirmed_at)
      : null;

    // Immediately sign out any session returned when auto-confirm is enabled on Supabase
    if (signUpData.session) {
      await supabase.auth.signOut();
    }

    // Set authoritative app_metadata via Admin client
    const supabaseAdmin = getSupabaseAdminClient();
    await supabaseAdmin.auth.admin.updateUserById(createdAuthUserId, {
      app_metadata: {
        roleCode: "EMPLOYEE",
        approvalStatus: "PENDING_APPROVAL",
      },
    });

    const passwordHash = await hashPassword(data.password);
    const todayKey = getDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
    const joiningDate = data.joiningDate
      ? new Date(`${data.joiningDate}T00:00:00.000Z`)
      : new Date(`${todayKey}T00:00:00.000Z`);

    const result = await prisma.$transaction(async (tx) => {
      const employeeCode = await generateNextEmployeeCode(tx);

      const baseUsername =
        normalizedEmail
          .split("@")[0]
          .replace(/[^a-z0-9._-]/g, "")
          .slice(0, 24) || "employee";
      let username = baseUsername;
      let suffix = 1;
      while (await tx.user.findUnique({ where: { username } })) {
        suffix += 1;
        username = `${baseUsername}${suffix}`;
      }

      const user = await tx.user.create({
        data: {
          authUserId: createdAuthUserId,
          username,
          email: normalizedEmail,
          fullName: data.fullName,
          passwordHash,
          roleId: employeeRole.id,
          roleCode: "EMPLOYEE",
          isActive: false,
          emailVerifiedAt,
        },
      });

      const employee = await tx.employee.create({
        data: {
          employeeCode,
          userId: user.id,
          fullName: data.fullName,
          email: normalizedEmail,
          phone: data.phone || null,
          gender: data.gender || null,
          address: data.address || null,
          departmentId: data.departmentId,
          designation: data.designation,
          joiningDate,
          employmentType: data.employmentType,
          monthlySalary: 0,
          status: "PENDING_APPROVAL",
        },
        include: {
          department: { select: { id: true, name: true, code: true } },
        },
      });

      await tx.salary.create({
        data: {
          employeeId: employee.id,
          baseMonthlySalary: 0,
        },
      });

      const admins = await tx.user.findMany({
        where: { roleCode: { in: ["SUPER_ADMIN", "ADMIN"] }, isActive: true },
        select: { id: true },
      });

      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((adm) => ({
            userId: adm.id,
            title: "New Employee Registration Pending Approval",
            message: `${employee.fullName} (${employee.employeeCode}) registered for ${employee.department.name} and awaits Super Admin approval.`,
            type: "warning",
            link: "/admin/employees?status=PENDING_APPROVAL",
          })),
        });
      }

      return { user, employee };
    });

    await supabaseAdmin.auth.admin.updateUserById(createdAuthUserId, {
      app_metadata: {
        roleCode: "EMPLOYEE",
        approvalStatus: "PENDING_APPROVAL",
        emsUserId: result.user.id,
        employeeId: result.employee.id,
      },
    });

    await logActivity({
      userId: result.user.id,
      action: "SELF_REGISTER_EMPLOYEE",
      entityType: "Employee",
      entityId: result.employee.id,
      details: {
        employeeCode: result.employee.employeeCode,
        email: normalizedEmail,
        status: "PENDING_APPROVAL",
      },
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        employee: {
          id: result.employee.id,
          employeeCode: result.employee.employeeCode,
          fullName: result.employee.fullName,
          email: result.employee.email,
          status: result.employee.status,
          joiningDate: result.employee.joiningDate,
          department: result.employee.department,
        },
        emailVerificationRequired: !emailVerifiedAt,
        message: emailVerifiedAt
          ? `Registration submitted (${result.employee.employeeCode}). Awaiting Super Admin approval.`
          : `Registration submitted (${result.employee.employeeCode}). Check your email to verify your address, then wait for Super Admin approval.`,
      },
      { status: 201 }
    );
  } catch (error) {
    if (createdAuthUserId) {
      try {
        await getSupabaseAdminClient().auth.admin.deleteUser(createdAuthUserId);
      } catch {
        // Best-effort cleanup
      }
    }
    console.error("Self-registration error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Registration failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
