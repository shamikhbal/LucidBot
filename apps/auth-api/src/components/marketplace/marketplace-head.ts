import { isNotFound } from "@tanstack/solid-router";
import { ownPageMeta } from "../../lib/own-page-meta";
import { uploadedCardMeta } from "../../lib/social-cards";
import {
  isMarketplaceMissingData,
  type MarketplaceHeadText,
  type MarketplaceListingHeadText,
} from "./marketplace-page-text";

const NOINDEX = { name: "robots", content: "noindex, nofollow" } as const;

export function marketplaceIndexHead(route: string, siteUrl: string, text: MarketplaceHeadText | undefined) {
  const url = new URL(route, siteUrl).toString();
  if (!text) return { links: [{ rel: "canonical", href: url }] };
  return {
    meta: ownPageMeta(url, text),
    links: [{ rel: "canonical", href: url }],
  };
}

export interface MarketplaceListingHeadInput {
  path: string;
  text: MarketplaceListingHeadText;
  cardUrl: string | null | undefined;
  pending: boolean;
}

export async function marketplaceListingHead(input: MarketplaceListingHeadInput, siteUrl: string) {
  const url = new URL(input.path, siteUrl).toString();
  const { AGENT_TEMPLATE_CARD } = await import("@openbot/contracts/ipc");
  const card = uploadedCardMeta({ path: input.cardUrl, alt: input.text.imageAlt, ...AGENT_TEMPLATE_CARD }, siteUrl);
  return {
    meta: [...ownPageMeta(url, input.text), ...(input.pending ? [NOINDEX] : []), ...card],
    links: [{ rel: "canonical", href: url }],
  };
}

export function marketplaceMissingHead(error: unknown) {
  if (!isNotFound(error)) return {};
  const data = error.data;
  const meta = [NOINDEX];
  if (!isMarketplaceMissingData(data)) return { meta };
  return { meta: [{ title: data.text.title }, ...meta] };
}

export function marketplaceListingHeaders(pending: boolean): Record<string, string> {
  if (!pending) return {};
  return { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" };
}
