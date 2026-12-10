import { requirePageSession } from "@/lib/auth/server";
import { UsersManager } from "@/components/users/users-manager";

export default async function AdminUsersPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <UsersManager />;
}
