import { requirePageSession } from "@/lib/auth/server";
import { ClientsWorkspace } from "@/components/clients/clients-workspace";

export default async function AdminClientsPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <ClientsWorkspace />;
}
