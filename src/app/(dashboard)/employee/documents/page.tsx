import { requirePageSession } from "@/lib/auth/server";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";

export default async function EmployeeDocumentsPage() {
  await requirePageSession(["EMPLOYEE"]);
  return <DocumentsWorkspace />;
}
