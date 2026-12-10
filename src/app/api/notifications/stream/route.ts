import { getSession } from "@/lib/auth/server";
import { prisma } from "@/lib/db/prisma";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  let intervalId: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const sendSnapshot = async () => {
        try {
          const [notifications, unreadCount] = await Promise.all([
            prisma.notification.findMany({
              where: { userId: session.userId },
              orderBy: { createdAt: "desc" },
              take: 15,
            }),
            prisma.notification.count({
              where: { userId: session.userId, isRead: false },
            }),
          ]);
          const payload = `data: ${JSON.stringify({ notifications, unreadCount })}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          // Ignore stream send error when closed
        }
      };

      await sendSnapshot();
      intervalId = setInterval(sendSnapshot, 10000);

      request.signal.addEventListener("abort", () => {
        if (intervalId) clearInterval(intervalId);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
    cancel() {
      if (intervalId) clearInterval(intervalId);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
