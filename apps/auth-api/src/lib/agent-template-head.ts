import type { AgentTemplateDetail } from "@openbot/contracts/ipc";
import { agentTemplatePath } from "./agent-template-path";
import { ownPageMeta } from "./own-page-meta";
import { uploadedCardMeta } from "./social-cards";

const FALLBACK_DESCRIPTION = "A LucidBot agent that you can add to your own team.";

export async function agentTemplateHead(template: AgentTemplateDetail, siteUrl: string) {
  const { AGENT_TEMPLATE_CARD } = await import("@openbot/contracts/ipc");
  const url = new URL(agentTemplatePath(template.id), siteUrl).toString();
  const title = `${template.name} — LucidBot agent`;
  const description = template.title || FALLBACK_DESCRIPTION;
  const alt = `${template.name}, a LucidBot agent`;
  return {
    meta: [
      ...ownPageMeta(url, { title, description }),
      { name: "robots", content: "noindex, nofollow" },
      ...uploadedCardMeta({ path: template.cardUrl, alt, ...AGENT_TEMPLATE_CARD }, siteUrl),
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
