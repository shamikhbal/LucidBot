import { z } from "zod";

const relayedEmailSchema = z.object({
  config: z.object({ from: z.string() }),
  message: z.object({
    email: z.string(),
    replyTo: z.string().optional(),
    content: z.object({ subject: z.string(), text: z.string(), html: z.string() }),
  }),
});

export async function catchEmail(catcherUrl: string, request: { json: () => Promise<unknown> }): Promise<Response> {
  const { config, message } = relayedEmailSchema.parse(await request.json());
  const response = await fetch(new URL("/api/v1/send", catcherUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: { Name: "LucidBot", Email: config.from },
      To: [{ Email: message.email }],
      ...(message.replyTo ? { ReplyTo: [{ Email: message.replyTo }] } : {}),
      Subject: message.content.subject,
      Text: message.content.text,
      HTML: message.content.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return new Response(null, { status: 204 });
  return Response.json({ error: "email_delivery_refused" }, { status: 502 });
}
