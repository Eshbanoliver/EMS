import { NextResponse, type NextRequest } from "next/server";
import { GET as getReportData } from "../route";
import { generateTablePdfBuffer, toCsvString } from "@/lib/exports/export";

export async function GET(request: NextRequest) {
  const res = await getReportData(request);
  if (!res.ok) return res;

  const data = (await res.json()) as {
    type: string;
    headers: string[];
    rows: (string | number)[][];
  };

  const format = request.nextUrl.searchParams.get("format") || "csv";
  const from = request.nextUrl.searchParams.get("from") || "All";
  const to = request.nextUrl.searchParams.get("to") || "Present";

  if (format === "pdf") {
    const pdf = generateTablePdfBuffer({
      title: `EMS Report — ${data.type.replace(/-/g, " ").toUpperCase()}`,
      subtitle: `Date Range: ${from} to ${to} · Generated ${new Date().toISOString().slice(0, 10)}`,
      headers: data.headers,
      rows: data.rows,
    });
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="ems-${data.type}.pdf"`,
      },
    });
  }

  const csv = toCsvString(data.headers, data.rows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ems-${data.type}.csv"`,
    },
  });
}
