import { PrismaClient, RoleCode } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ROLE_PERMISSIONS } from "../src/lib/permissions/rbac";
import { ensureSupabaseAuthUser } from "../src/lib/supabase/auth-sync";

const prisma = new PrismaClient();

async function upsertSeedUser(params: {
  username: string;
  email: string;
  fullName: string;
  password: string;
  passwordHash: string;
  roleId: string;
  roleCode: RoleCode;
}) {
  const existing = await prisma.user.findUnique({
    where: { username: params.username },
    select: { id: true, authUserId: true },
  });

  let authUserId = existing?.authUserId || null;
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SECRET_KEY &&
    !authUserId
  ) {
    authUserId = await ensureSupabaseAuthUser({
      email: params.email,
      password: params.password,
      fullName: params.fullName,
      roleCode: params.roleCode,
      isActive: true,
    });
  }

  return prisma.user.upsert({
    where: { username: params.username },
    update: {
      ...(authUserId && !existing?.authUserId ? { authUserId } : {}),
    },
    create: {
      authUserId,
      username: params.username,
      email: params.email.toLowerCase(),
      fullName: params.fullName,
      passwordHash: params.passwordHash,
      roleId: params.roleId,
      roleCode: params.roleCode,
      isActive: true,
    },
  });
}

async function main() {
  console.log("Seeding EMS PostgreSQL database...");

  // 1. Seed Roles & Permissions
  const allPermissionCodes = Array.from(
    new Set(Object.values(ROLE_PERMISSIONS).flat())
  );

  for (const code of allPermissionCodes) {
    const [mod] = code.split(":");
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: {
        code,
        module: mod,
        description: `Access permission ${code}`,
      },
    });
  }

  const roleDefs: { code: RoleCode; name: string; description: string }[] = [
    { code: "SUPER_ADMIN", name: "Super Admin", description: "Complete system access" },
    { code: "ADMIN", name: "Admin", description: "System administrator" },
    { code: "MANAGER", name: "Manager", description: "Department & team manager" },
    { code: "EMPLOYEE", name: "Employee", description: "Standard staff member" },
    { code: "TELEMARKETING", name: "Telemarketing", description: "CRM & lead specialist" },
    { code: "CUSTOMER", name: "Customer", description: "Client portal user" },
  ];

  const roleMap = new Map<RoleCode, string>();
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roleMap.set(r.code, role.id);

    const perms = ROLE_PERMISSIONS[r.code] || [];
    for (const pCode of perms) {
      const perm = await prisma.permission.findUnique({ where: { code: pCode } });
      if (perm) {
        await prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: { roleId: role.id, permissionId: perm.id },
          },
          update: {},
          create: { roleId: role.id, permissionId: perm.id },
        });
      }
    }
  }

  // 2. Seed Departments
  const deptDefs = [
    { code: "IT", name: "IT", description: "Software Engineering & Infrastructure" },
    { code: "HR", name: "HR", description: "Human Resources & People Ops" },
    { code: "FIN", name: "Finance", description: "Accounting & Payroll" },
    { code: "MKT", name: "Marketing", description: "Growth & Brand Marketing" },
    { code: "OPS", name: "Operations", description: "Delivery & Support Operations" },
    { code: "SLS", name: "Telemarketing", description: "Outbound Sales & Lead Generation" },
  ];
  const deptMap = new Map<string, string>();
  for (const d of deptDefs) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, description: d.description },
      create: d,
    });
    deptMap.set(d.code, dept.id);
  }

  // 3. Default Attendance Rules (Asia/Kolkata)
  await prisma.attendanceRule.upsert({
    where: { name: "Default Corporate Policy" },
    update: {
      timezone: "Asia/Kolkata",
      officeStartTime: "09:30",
      officeEndTime: "18:00",
      lateArrivalLimit: "09:40",
      halfDayLimit: "13:30",
      halfDayHoursThreshold: 4.0,
      minimumWorkingHours: 8.0,
      overtimeStartTime: "18:00",
    },
    create: {
      name: "Default Corporate Policy",
      isDefault: true,
      timezone: "Asia/Kolkata",
      officeStartTime: "09:30",
      officeEndTime: "18:00",
      lateArrivalLimit: "09:40",
      halfDayLimit: "13:30",
      halfDayHoursThreshold: 4.0,
      minimumWorkingHours: 8.0,
      overtimeStartTime: "18:00",
      overtimeRateMultiplier: 1.5,
      latePenaltyRate: 0.1,
      halfDayPenaltyRate: 0.5,
      unpaidLeaveDeductionRate: 1.0,
      weeklyOffDays: ["SUNDAY"],
    },
  });

  // 4. Holidays
  const holidays = [
    { name: "Republic Day", dateKey: "2026-01-26", date: new Date("2026-01-26T00:00:00Z") },
    { name: "Independence Day", dateKey: "2026-08-15", date: new Date("2026-08-15T00:00:00Z") },
    { name: "Christmas Day", dateKey: "2026-12-25", date: new Date("2026-12-25T00:00:00Z") },
  ];
  for (const h of holidays) {
    await prisma.holiday.upsert({
      where: { dateKey: h.dateKey },
      update: {},
      create: h,
    });
  }

  // 5. System Settings
  const settings = [
    { key: "max_upload_size_mb", value: "10", category: "storage", description: "Max document upload size in MB" },
    { key: "company_name", value: "EMS Enterprise Solutions", category: "general", description: "Organization Name" },
    { key: "default_currency", value: "INR", category: "payroll", description: "Default payroll currency" },
  ];
  for (const s of settings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  // 6. Seed Users & Employees (5 distinct roles) — idempotent & synced with Supabase Auth
  const seedPassword = process.env.SEED_DEMO_PASSWORD || "Demo@1234";
  const passwordHash = await bcrypt.hash(seedPassword, 12);

  const adminUser = await upsertSeedUser({
    username: "admin",
    email: "admin@ems-enterprise.com",
    fullName: "System Administrator",
    password: seedPassword,
    passwordHash,
    roleId: roleMap.get("SUPER_ADMIN")!,
    roleCode: "SUPER_ADMIN",
  });

  const managerUser = await upsertSeedUser({
    username: "sarah.manager",
    email: "sarah.manager@ems-enterprise.com",
    fullName: "Sarah Johnson",
    password: seedPassword,
    passwordHash,
    roleId: roleMap.get("MANAGER")!,
    roleCode: "MANAGER",
  });

  const empUser1 = await upsertSeedUser({
    username: "john.doe",
    email: "john.doe@ems-enterprise.com",
    fullName: "John Doe",
    password: seedPassword,
    passwordHash,
    roleId: roleMap.get("EMPLOYEE")!,
    roleCode: "EMPLOYEE",
  });

  const empUser2 = await upsertSeedUser({
    username: "jane.smith",
    email: "jane.smith@ems-enterprise.com",
    fullName: "Jane Smith",
    password: seedPassword,
    passwordHash,
    roleId: roleMap.get("EMPLOYEE")!,
    roleCode: "EMPLOYEE",
  });

  const teleUser = await upsertSeedUser({
    username: "carlos.tele",
    email: "carlos.rivera@ems-enterprise.com",
    fullName: "Carlos Rivera",
    password: seedPassword,
    passwordHash,
    roleId: roleMap.get("TELEMARKETING")!,
    roleCode: "TELEMARKETING",
  });

  const customerUser = await upsertSeedUser({
    username: "customer001",
    email: "john.customer@techcorp.com",
    fullName: "John Customer",
    password: seedPassword,
    passwordHash,
    roleId: roleMap.get("CUSTOMER")!,
    roleCode: "CUSTOMER",
  });

  // Employees
  const sarahEmp = await prisma.employee.upsert({
    where: { employeeCode: "EMP-0001" },
    update: {},
    create: {
      employeeCode: "EMP-0001",
      userId: managerUser.id,
      fullName: "Sarah Johnson",
      email: "sarah.manager@ems-enterprise.com",
      phone: "+91 98765 10001",
      gender: "Female",
      address: "101 Tech Park, Bengaluru",
      departmentId: deptMap.get("IT")!,
      designation: "Engineering Manager",
      employmentType: "FULL_TIME",
      monthlySalary: 95000,
      bankName: "HDFC Bank",
      bankAccountHolder: "Sarah Johnson",
      bankAccountNumber: "50100099112233",
      bankRoutingCode: "HDFC0000123",
      emergencyContactName: "David Johnson",
      emergencyContactPhone: "+91 98765 99001",
      emergencyContactRelation: "Spouse",
      status: "ACTIVE",
    },
  });

  const johnEmp = await prisma.employee.upsert({
    where: { employeeCode: "EMP-0002" },
    update: {},
    create: {
      employeeCode: "EMP-0002",
      userId: empUser1.id,
      fullName: "John Doe",
      email: "john.doe@ems-enterprise.com",
      phone: "+91 98765 10002",
      gender: "Male",
      address: "42 Indiranagar, Bengaluru",
      departmentId: deptMap.get("IT")!,
      designation: "Senior Full-Stack Developer",
      reportingManagerId: sarahEmp.id,
      employmentType: "FULL_TIME",
      monthlySalary: 65000,
      bankName: "ICICI Bank",
      bankAccountHolder: "John Doe",
      bankAccountNumber: "000201554433",
      bankRoutingCode: "ICIC0000042",
      emergencyContactName: "Mary Doe",
      emergencyContactPhone: "+91 98765 99002",
      emergencyContactRelation: "Mother",
      status: "ACTIVE",
    },
  });

  const janeEmp = await prisma.employee.upsert({
    where: { employeeCode: "EMP-0003" },
    update: {},
    create: {
      employeeCode: "EMP-0003",
      userId: empUser2.id,
      fullName: "Jane Smith",
      email: "jane.smith@ems-enterprise.com",
      phone: "+91 98765 10003",
      gender: "Female",
      address: "18 Koramangala, Bengaluru",
      departmentId: deptMap.get("HR")!,
      designation: "HR Specialist",
      reportingManagerId: sarahEmp.id,
      employmentType: "FULL_TIME",
      monthlySalary: 55000,
      status: "ACTIVE",
    },
  });

  const mikeEmp = await prisma.employee.upsert({
    where: { employeeCode: "EMP-0004" },
    update: {},
    create: {
      employeeCode: "EMP-0004",
      fullName: "Mike Johnson",
      email: "mike.johnson@ems-enterprise.com",
      phone: "+91 98765 10004",
      gender: "Male",
      departmentId: deptMap.get("FIN")!,
      designation: "Senior Accountant",
      reportingManagerId: sarahEmp.id,
      employmentType: "FULL_TIME",
      monthlySalary: 58000,
      status: "ACTIVE",
    },
  });

  const carlosEmp = await prisma.employee.upsert({
    where: { employeeCode: "EMP-0005" },
    update: {},
    create: {
      employeeCode: "EMP-0005",
      userId: teleUser.id,
      fullName: "Carlos Rivera",
      email: "carlos.rivera@ems-enterprise.com",
      phone: "+91 98765 10005",
      gender: "Male",
      departmentId: deptMap.get("SLS")!,
      designation: "Senior Telemarketing Executive",
      reportingManagerId: sarahEmp.id,
      employmentType: "FULL_TIME",
      monthlySalary: 45000,
      status: "ACTIVE",
    },
  });

  // Salary profiles
  for (const emp of [sarahEmp, johnEmp, janeEmp, mikeEmp, carlosEmp]) {
    await prisma.salary.upsert({
      where: { employeeId: emp.id },
      update: {},
      create: {
        employeeId: emp.id,
        baseMonthlySalary: emp.monthlySalary,
        hraPercentage: 20,
        allowances: 2500,
      },
    });
  }

  // Tasks (including accepted & upcoming deadlines for Task Timesheet)
  const now = new Date();
  const in12Hours = new Date(now.getTime() + 12 * 3600 * 1000);
  const in3Days = new Date(now.getTime() + 72 * 3600 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 48 * 3600 * 1000);

  const taskSeed = [
    {
      taskCode: "TSK-0001",
      title: "Customer Portal API Integration",
      description: "Build REST endpoints and connect customer portal order tracking.",
      category: "Development",
      tags: ["api", "portal", "priority"],
      assignedToId: johnEmp.id,
      assignedById: sarahEmp.id,
      createdByUserId: managerUser.id,
      priority: "HIGH" as const,
      status: "IN_PROGRESS" as const,
      progress: 65,
      acceptedAt: new Date(now.getTime() - 18 * 3600 * 1000),
      deliveryDeadline: in3Days,
      estimatedHours: 24,
      managerComments: "Ensure server-side pagination and Zod validation.",
    },
    {
      taskCode: "TSK-0002",
      title: "Security Audit & RBAC Verification",
      description: "Verify role guards across all employee and billing API routes.",
      category: "Security",
      tags: ["security", "rbac"],
      assignedToId: johnEmp.id,
      assignedById: sarahEmp.id,
      createdByUserId: managerUser.id,
      priority: "HIGH" as const,
      status: "ACCEPTED" as const,
      progress: 25,
      acceptedAt: new Date(now.getTime() - 6 * 3600 * 1000),
      deliveryDeadline: in12Hours,
      estimatedHours: 8,
    },
    {
      taskCode: "TSK-0003",
      title: "Q4 Employee Onboarding Handbook",
      description: "Update HR onboarding policies and holiday schedule documentation.",
      category: "HR",
      tags: ["onboarding", "docs"],
      assignedToId: janeEmp.id,
      assignedById: sarahEmp.id,
      createdByUserId: managerUser.id,
      priority: "MEDIUM" as const,
      status: "COMPLETED" as const,
      progress: 100,
      acceptedAt: new Date(now.getTime() - 96 * 3600 * 1000),
      deliveryDeadline: in3Days,
      completedAt: new Date(now.getTime() - 12 * 3600 * 1000),
      estimatedHours: 12,
    },
    {
      taskCode: "TSK-0004",
      title: "Monthly Payroll Reconciliation",
      description: "Reconcile attendance deductions and overtime approvals.",
      category: "Finance",
      tags: ["payroll", "audit"],
      assignedToId: mikeEmp.id,
      assignedById: sarahEmp.id,
      createdByUserId: adminUser.id,
      priority: "HIGH" as const,
      status: "OVERDUE" as const,
      progress: 40,
      acceptedAt: new Date(now.getTime() - 120 * 3600 * 1000),
      deliveryDeadline: twoDaysAgo,
      estimatedHours: 10,
    },
  ];

  for (const t of taskSeed) {
    await prisma.task.upsert({
      where: { taskCode: t.taskCode },
      update: {},
      create: t,
    });
  }

  // Clients & Orders & Payments & Feedback
  const client1 = await prisma.client.upsert({
    where: { clientCode: "CLT-001" },
    update: {},
    create: {
      clientCode: "CLT-001",
      userId: customerUser.id,
      name: "John Customer",
      companyName: "TechCorp Solutions",
      email: "john.customer@techcorp.com",
      phone: "+1-555-0101",
      address: "123 Tech Street, Silicon Valley, CA 94025",
      serviceDetails: "Enterprise Web Platform & Support",
      assignedEmployeeId: sarahEmp.id,
      status: "ACTIVE",
      notes: "Premium enterprise client with priority SLA.",
    },
  });

  const client2 = await prisma.client.upsert({
    where: { clientCode: "CLT-002" },
    update: {},
    create: {
      clientCode: "CLT-002",
      name: "Alice Johnson",
      companyName: "InnovateLab Inc.",
      email: "alice@innovatelab.com",
      phone: "+1-555-0102",
      address: "456 Innovation Blvd, Austin, TX 78701",
      serviceDetails: "ERP Implementation & Training",
      assignedEmployeeId: johnEmp.id,
      status: "ACTIVE",
      notes: "Quarterly retainer active.",
    },
  });

  const order1 = await prisma.order.upsert({
    where: { orderCode: "ORD-2026-001" },
    update: {},
    create: {
      orderCode: "ORD-2026-001",
      clientId: client1.id,
      assignedEmployeeId: johnEmp.id,
      title: "Enterprise Website Redesign",
      description: "Full responsive Next.js portal redesign with analytics.",
      orderValue: 120000,
      deliveryDate: new Date(now.getTime() + 14 * 86400 * 1000),
      status: "IN_PROGRESS",
      progress: 75,
      remarks: "Mobile responsiveness approved by client.",
    },
  });

  const order2 = await prisma.order.upsert({
    where: { orderCode: "ORD-2026-002" },
    update: {},
    create: {
      orderCode: "ORD-2026-002",
      clientId: client1.id,
      assignedEmployeeId: janeEmp.id,
      title: "SEO & Analytics Package",
      description: "Technical SEO audit and dashboard setup.",
      orderValue: 45000,
      deliveryDate: new Date(now.getTime() - 5 * 86400 * 1000),
      status: "COMPLETED",
      progress: 100,
      remarks: "Delivered on schedule.",
    },
  });

  const existingPayments = await prisma.payment.count({ where: { orderId: order1.id } });
  if (existingPayments === 0) {
    await prisma.payment.createMany({
      data: [
        {
          orderId: order1.id,
          amount: 70000,
          paymentMethod: "BANK_TRANSFER",
          status: "PAID",
          paidAt: new Date(now.getTime() - 10 * 86400 * 1000),
          transactionRef: "TXN-2026-8812",
        },
        {
          orderId: order1.id,
          amount: 50000,
          paymentMethod: "QR_CODE",
          status: "PENDING",
          dueDate: new Date(now.getTime() + 7 * 86400 * 1000),
        },
        {
          orderId: order2.id,
          amount: 45000,
          paymentMethod: "CREDIT_CARD",
          status: "PAID",
          paidAt: new Date(now.getTime() - 6 * 86400 * 1000),
          transactionRef: "TXN-2026-8790",
        },
      ],
    });
  }

  const existingFeedback = await prisma.feedback.count();
  if (existingFeedback === 0) {
    await prisma.feedback.createMany({
      data: [
        {
          clientId: client1.id,
          orderId: order2.id,
          customerName: "John Customer",
          customerEmail: "john.customer@techcorp.com",
          category: "Website Redesign",
          description: "Excellent work on the portal redesign. Delivery was prompt and responsive.",
          rating: 5,
          priority: "LOW",
          assignedEmployeeId: sarahEmp.id,
          response: "Thank you for the feedback! Glad the portal improved engagement.",
          status: "RESPONDED",
          respondedAt: new Date(),
        },
        {
          clientId: client2.id,
          customerName: "Alice Johnson",
          customerEmail: "alice@innovatelab.com",
          category: "ERP Implementation",
          description: "Good implementation overall, requesting additional team training sessions.",
          rating: 4,
          priority: "MEDIUM",
          assignedEmployeeId: janeEmp.id,
          status: "PENDING",
        },
      ],
    });
  }

  // Telemarketing Leads, Call Logs, Reminders
  const leadSeed = [
    {
      leadCode: "L-001",
      customerName: "Robert Chen",
      company: "Manufacturing Plus",
      phone: "+91 98100 22001",
      email: "r.chen@manufacturing.com",
      source: "Inbound Web",
      assignedToId: carlosEmp.id,
      status: "INTERESTED" as const,
      estimatedValue: 85000,
      lastContactDate: now,
      nextFollowUp: new Date(now.getTime() + 86400 * 1000),
      notes: "Requested pricing sheet for 50 seats.",
    },
    {
      leadCode: "L-002",
      customerName: "Maria Gonzalez",
      company: "RetailPlus Ltd",
      phone: "+91 98100 22002",
      email: "maria@retailplus.com",
      source: "LinkedIn",
      assignedToId: carlosEmp.id,
      status: "FOLLOW_UP" as const,
      estimatedValue: 60000,
      lastContactDate: now,
      nextFollowUp: new Date(now.getTime() + 2 * 86400 * 1000),
      notes: "Demo scheduled for this week.",
    },
    {
      leadCode: "L-003",
      customerName: "David Kim",
      company: "CloudScale Systems",
      phone: "+91 98100 22003",
      email: "dkim@cloudscale.io",
      source: "Referral",
      assignedToId: carlosEmp.id,
      status: "CONVERTED" as const,
      estimatedValue: 140000,
      lastContactDate: now,
      notes: "Signed annual contract.",
    },
  ];
  for (const l of leadSeed) {
    await prisma.lead.upsert({
      where: { leadCode: l.leadCode },
      update: {},
      create: l,
    });
  }

  const firstLead = await prisma.lead.findUnique({ where: { leadCode: "L-001" } });
  if (firstLead) {
    const callCount = await prisma.callLog.count({ where: { leadId: firstLead.id } });
    if (callCount === 0) {
      await prisma.callLog.create({
        data: {
          leadId: firstLead.id,
          callerId: carlosEmp.id,
          outcome: "INTERESTED",
          durationMinutes: 6.5,
          notes: "Discussed enterprise rollout timeline.",
        },
      });
    }
    const remCount = await prisma.reminder.count({ where: { userId: teleUser.id } });
    if (remCount === 0) {
      await prisma.reminder.create({
        data: {
          leadId: firstLead.id,
          userId: teleUser.id,
          title: "Send revised quote to Robert Chen",
          remindAt: new Date(now.getTime() + 4 * 3600 * 1000),
          priority: "HIGH",
        },
      });
    }
  }

  // Support Ticket
  const ticket = await prisma.supportTicket.upsert({
    where: { ticketCode: "TKT-0001" },
    update: {},
    create: {
      ticketCode: "TKT-0001",
      clientId: client1.id,
      createdByUserId: customerUser.id,
      assignedToId: managerUser.id,
      subject: "Staging portal access for QA team",
      description: "Please provision 3 staging accounts for our QA team to review sprint 4.",
      category: "project",
      priority: "HIGH",
      status: "IN_PROGRESS",
    },
  });
  const msgCount = await prisma.ticketMessage.count({ where: { ticketId: ticket.id } });
  if (msgCount === 0) {
    await prisma.ticketMessage.createMany({
      data: [
        {
          ticketId: ticket.id,
          senderId: customerUser.id,
          message: "Please share the credentials once ready.",
          isInternalNote: false,
        },
        {
          ticketId: ticket.id,
          senderId: managerUser.id,
          message: "Provisioning now — will update shortly.",
          isInternalNote: false,
        },
      ],
    });
  }

  // Welcome Notification
  const notifCount = await prisma.notification.count({ where: { userId: adminUser.id } });
  if (notifCount === 0) {
    await prisma.notification.create({
      data: {
        userId: adminUser.id,
        title: "EMS Platform Initialized",
        message: "PostgreSQL database seeded with all 5 roles and operational data.",
        type: "success",
      },
    });
  }

  console.log("Seeding complete!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
