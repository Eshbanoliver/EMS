import { requirePageSession } from "@/lib/auth/server";
import { FeedbackWorkspace } from "@/components/feedback/feedback-workspace";

export default async function AdminFeedbackPage() {
  await requirePageSession(["SUPER_ADMIN", "ADMIN"]);
  return <FeedbackWorkspace />;
}
