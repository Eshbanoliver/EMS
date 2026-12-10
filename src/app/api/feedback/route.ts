import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/permissions/rbac";
import { feedbackSchema } from "@/lib/validations";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const status = request.nextUrl.searchParams.get("status") || "";
  const search = request.nextUrl.searchParams.get("search")?.trim() || "";

  const where: Prisma.FeedbackWhereInput = {};
  if (session.roleCode === "CUSTOMER") {
    if (!session.clientId) return NextResponse.json({ feedbacks: [] });
    where.clientId = session.clientId;
  } else if (session.roleCode === "EMPLOYEE" && session.employeeId) {
    where.assignedEmployeeId = session.employeeId;
  } else if (
    !isAdminRole(session.roleCode) &&
    session.roleCode !== "MANAGER" &&
    session.roleCode !== "TELEMARKETING"
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (status) where.status = status as Prisma.EnumFeedbackStatusFilter["equals"];
  if (search) {
    where.OR = [
      { customerName: { contains: search, mode: "insensitive" } },
      { category: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const feedbacks = await prisma.feedback.findMany({
    where,
    include: {
      client: { select: { id: true, clientCode: true, companyName: true } },
      order: { select: { id: true, orderCode: true, title: true } },
      assignedEmployee: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ feedbacks });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const body = await request.json();
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid feedback payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const feedback = await prisma.feedback.create({
    data: {
      clientId: session.clientId || data.clientId || null,
      orderId: data.orderId || null,
      customerName: data.customerName,
      customerEmail: data.customerEmail || session.email,
      category: data.category,
      description: data.description,
      rating: data.rating,
      priority: data.rating <= 2 ? "URGENT" : data.priority,
      status: data.rating <= 2 ? "URGENT" : "PENDING",
      assignedEmployeeId: data.assignedEmployeeId || null,
    },
  });

  return NextResponse.json({ feedback }, { status: 201 });
}
