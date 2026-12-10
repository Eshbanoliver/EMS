import type { Prisma } from "@prisma/client";

/**
 * Computes the next sequential Employee ID in EMP0001, EMP0002, ... format.
 * Parses numeric suffixes across existing employeeCode entries (e.g. EMP0001 or EMP-0001)
 * so new IDs remain strictly sequential and unique without modifying legacy records.
 */
export function computeNextEmployeeCodeFromList(existingCodes: string[]): string {
  let maxNumber = 0;
  for (const code of existingCodes) {
    const match = /^EMP-?(\d+)$/i.exec(code.trim());
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num > maxNumber) {
        maxNumber = num;
      }
    }
  }
  const nextNum = maxNumber + 1;
  return `EMP${String(nextNum).padStart(4, "0")}`;
}

export async function generateNextEmployeeCode(
  tx: Prisma.TransactionClient
): Promise<string> {
  const existing = await tx.employee.findMany({
    select: { employeeCode: true },
  });
  let candidate = computeNextEmployeeCodeFromList(
    existing.map((e) => e.employeeCode)
  );
  let num = Number(candidate.replace(/\D/g, "")) || existing.length + 1;

  while (await tx.employee.findUnique({ where: { employeeCode: candidate } })) {
    num += 1;
    candidate = `EMP${String(num).padStart(4, "0")}`;
  }
  return candidate;
}
