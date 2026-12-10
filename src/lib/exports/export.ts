import { jsPDF } from "jspdf";

export function toCsvString(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): string {
  const escapeCell = (value: string | number | boolean | null | undefined) => {
    const str = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];
  return lines.join("\r\n");
}

export function generateTablePdfBuffer(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
}): Buffer {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(params.title, margin, 42);

  if (params.subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(params.subtitle, margin, 60);
    doc.setTextColor(0);
  }

  let y = params.subtitle ? 84 : 70;
  const colCount = Math.max(1, params.headers.length);
  const colWidth = (pageWidth - margin * 2) / colCount;

  const drawHeader = () => {
    doc.setFillColor(37, 99, 235);
    doc.rect(margin, y, pageWidth - margin * 2, 22, "F");
    doc.setTextColor(255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    params.headers.forEach((header, i) => {
      doc.text(String(header).slice(0, 22), margin + i * colWidth + 6, y + 14);
    });
    doc.setTextColor(0);
    y += 22;
  };

  drawHeader();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  params.rows.forEach((row, idx) => {
    if (y > pageHeight - 45) {
      doc.addPage();
      y = 40;
      drawHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, pageWidth - margin * 2, 20, "F");
    }

    row.forEach((cell, i) => {
      const text = String(cell ?? "").slice(0, 26);
      doc.text(text, margin + i * colWidth + 6, y + 13);
    });

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 20, pageWidth - margin, y + 20);
    y += 20;
  });

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}

export function generatePayslipPdfBuffer(payslip: {
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  month: number;
  year: number;
  baseSalary: number;
  workingDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  unpaidLeaveDays: number;
  overtimeHours: number;
  overtimePay: number;
  latePenalty: number;
  halfDayDeduction: number;
  unpaidLeaveDeduction: number;
  otherDeductions: number;
  bonuses: number;
  netSalary: number;
}): Buffer {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const margin = 45;
  let y = 50;

  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 85, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("EMS ENTERPRISE — SALARY PAYSLIP", margin, 42);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Pay Period: ${String(payslip.month).padStart(2, "0")}/${payslip.year}`,
    margin,
    64
  );

  doc.setTextColor(0);
  y = 115;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Employee Details", margin, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const details = [
    [`Employee ID: ${payslip.employeeCode}`, `Department: ${payslip.department}`],
    [`Employee Name: ${payslip.employeeName}`, `Designation: ${payslip.designation}`],
    [
      `Working Days: ${payslip.workingDays}`,
      `Present / Late / Half: ${payslip.presentDays} / ${payslip.lateDays} / ${payslip.halfDays}`,
    ],
    [
      `Absent / Unpaid Leave: ${payslip.absentDays} / ${payslip.unpaidLeaveDays}`,
      `Approved Overtime: ${payslip.overtimeHours} hrs`,
    ],
  ];
  details.forEach(([left, right]) => {
    doc.text(left, margin, y);
    doc.text(right, 310, y);
    y += 18;
  });

  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Earnings & Deductions Breakdown", margin, y);
  y += 14;

  const lines: [string, string][] = [
    ["Base Monthly Salary", payslip.baseSalary.toFixed(2)],
    ["Approved Overtime Pay", `+ ${payslip.overtimePay.toFixed(2)}`],
    ["Allowances & Bonuses", `+ ${payslip.bonuses.toFixed(2)}`],
    ["Late Arrival Penalties", `- ${payslip.latePenalty.toFixed(2)}`],
    ["Half-Day Deductions", `- ${payslip.halfDayDeduction.toFixed(2)}`],
    ["Unpaid Leave / Absence Deductions", `- ${payslip.unpaidLeaveDeduction.toFixed(2)}`],
    ["Other Deductions", `- ${payslip.otherDeductions.toFixed(2)}`],
  ];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  lines.forEach(([label, val]) => {
    y += 22;
    doc.text(label, margin, y);
    doc.text(val, 490, y, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6, 510, y + 6);
  });

  y += 34;
  doc.setFillColor(239, 246, 255);
  doc.rect(margin, y - 16, 465, 32, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("NET CALCULATED SALARY", margin + 10, y + 4);
  doc.text(`INR ${payslip.netSalary.toFixed(2)}`, 495, y + 4, {
    align: "right",
  });

  return Buffer.from(doc.output("arraybuffer"));
}
