import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/server";
import {
  GOOGLE_SHEETS_TABS,
  isGoogleSheetsConfigured,
  retryFailedGoogleSheetsSyncs,
  syncAllToGoogleSheets,
} from "@/lib/google-sheets/sync";
import { logActivity } from "@/lib/utils/audit";

export async function GET() {
  const auth = await requireApiAuth({
    roles: ["SUPER_ADMIN", "ADMIN", "MANAGER"],
  });
  if (!auth.ok) return auth.response;

  const [lastSuccess, recentLogs, failedCount] = await Promise.all([
    prisma.googleSheetsSyncLog.findFirst({
      where: { status: "SUCCESS" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.googleSheetsSyncLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.googleSheetsSyncLog.count({
      where: { status: "FAILED" },
    }),
  ]);

  return NextResponse.json({
    configured: isGoogleSheetsConfigured(),
    spreadsheetIdSet: Boolean(process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim()),
    serviceAccountConfigured: Boolean(
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
        process.env.GOOGLE_PRIVATE_KEY?.trim()
    ),
    tabs: Object.values(GOOGLE_SHEETS_TABS),
    lastSuccessfulSyncAt: lastSuccess?.createdAt || null,
    failedCount,
    recentLogs,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth({ roles: ["SUPER_ADMIN", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const action = body?.action === "retry" ? "retry" : "sync_all";
  const month = typeof body?.month === "string" ? body.month : undefined;

  if (action === "retry") {
    const retryResult = await retryFailedGoogleSheetsSyncs(auth.session.userId);
    await logActivity({
      userId: auth.session.userId,
      action: "GOOGLE_SHEETS_RETRY",
      entityType: "GoogleSheetsSyncLog",
      entityId: "google-sheets",
      details: retryResult,
    });
    return NextResponse.json(retryResult);
  }

  const result = await syncAllToGoogleSheets(month, auth.session.userId);
  await logActivity({
    userId: auth.session.userId,
    action: "GOOGLE_SHEETS_MANUAL_SYNC",
    entityType: "GoogleSheetsSyncLog",
    entityId: month || "current",
    details: { status: result.status, month: month || "current" },
  });

  if (result.status === "FAILED") {
    return NextResponse.json(result, { status: 502 });
  }
  return NextResponse.json(result);
}
