import { type FIRST_TOUCH_CAMPAIGN_FIELDS, FIRST_TOUCH_CAMPAIGN_VALUE } from "@openbot/contracts/first-touch";
import { isOneOf } from "@openbot/contracts/runtime-values";
import { AUDIENCE_PATHS, type AudiencePath } from "./audience-paths";
import { BRAND_ROUTE } from "./brand-page";
import { CLA_ROUTE } from "./cla";
import { COMMERCIAL_LICENSE_ROUTE } from "./commercial-license";
import { CONTENT_COLLECTIONS } from "./content";
import { type CollectionId, type ContentCollection, findArticle } from "./content-collection";
import { CREDITS_ROUTE } from "./credits-page";
import { DPA_ROUTE } from "./dpa";
import { OPENBOT_DOWNLOAD_PAGE_LINKS } from "./landing-links";
import { MARKETPLACE_TAB_ROUTES } from "./marketplace-routes";
import { isPluginPath, type PluginPath } from "./plugin-links";
import { PRICING_ROUTE } from "./pricing-page";
import { PRIVACY_POLICY_ROUTE } from "./privacy-policy";
import { TEAMS_ROUTE } from "./teams-page";
import { TERMS_ROUTE } from "./terms";

export type ArticleReadDepth = "start" | "half" | "end";

export interface ArticleReference {
  collection: CollectionId;
  slug: string;
}

export const BILLING_RETURN_KINDS = ["plan", "license", "portal", "credits"] as const;
export type BillingReturnKind = (typeof BILLING_RETURN_KINDS)[number];

export type FormResult = "succeeded" | "failed" | "rate_limited";
type LandingDownloadPlatform = "linux" | "macos" | "windows" | "ios" | "android" | "chrome";

type CollectionIndexRoute = ContentCollection["indexRoute"];
type DownloadPagePath = (typeof OPENBOT_DOWNLOAD_PAGE_LINKS)[keyof typeof OPENBOT_DOWNLOAD_PAGE_LINKS];
type MarketplaceTabPath = (typeof MARKETPLACE_TAB_ROUTES)[keyof typeof MARKETPLACE_TAB_ROUTES];
export type LandingScreenPath =
  | "/"
  | "/join"
  | "/contact"
  | "/billing/return"
  | "/changelog"
  | "/agents"
  | typeof CREDITS_ROUTE
  | typeof TEAMS_ROUTE
  | typeof PRICING_ROUTE
  | typeof BRAND_ROUTE
  | typeof PRIVACY_POLICY_ROUTE
  | typeof TERMS_ROUTE
  | typeof COMMERCIAL_LICENSE_ROUTE
  | typeof DPA_ROUTE
  | typeof CLA_ROUTE
  | AudiencePath
  | DownloadPagePath
  | MarketplaceTabPath
  | PluginPath
  | CollectionIndexRoute
  | `${CollectionIndexRoute}/${string}`;

const FIXED_SCREEN_PATHS = [
  "/",
  "/join",
  "/contact",
  "/changelog",
  "/agents",
  CREDITS_ROUTE,
  TEAMS_ROUTE,
  PRICING_ROUTE,
  BRAND_ROUTE,
  PRIVACY_POLICY_ROUTE,
  TERMS_ROUTE,
  COMMERCIAL_LICENSE_ROUTE,
  DPA_ROUTE,
  CLA_ROUTE,
  ...AUDIENCE_PATHS,
  ...Object.values(OPENBOT_DOWNLOAD_PAGE_LINKS),
  ...Object.values(MARKETPLACE_TAB_ROUTES),
  "/news",
  "/guides",
  "/compare",
  "/providers",
] as const satisfies readonly LandingScreenPath[];

export function safeScreenPath(path: string): LandingScreenPath {
  if (isOneOf(FIXED_SCREEN_PATHS, path) || isPluginPath(path)) return path;
  const article = articleFromPath(path);
  if (!article) return "/";
  return `/${article.collection}/${article.slug}`;
}

function articleFromPath(path: string): ArticleReference | null {
  const [pathname = ""] = path.split(/[?#]/u);
  for (const collection of CONTENT_COLLECTIONS) {
    const prefix = `${collection.indexRoute}/`;
    if (!pathname.startsWith(prefix)) continue;
    const slug = pathname.slice(prefix.length);
    if (findArticle(collection, slug)) return { collection: collection.id, slug };
  }
  return null;
}

const CAMPAIGN_PARAMETERS = [
  { parameter: "utm_source", field: "utmSource" },
  { parameter: "utm_medium", field: "utmMedium" },
  { parameter: "utm_campaign", field: "utmCampaign" },
  { parameter: "utm_content", field: "utmContent" },
  { parameter: "utm_term", field: "utmTerm" },
] as const satisfies readonly { parameter: string; field: (typeof FIRST_TOUCH_CAMPAIGN_FIELDS)[number] }[];

export function campaignTags(href: string): ((typeof CAMPAIGN_PARAMETERS)[number] & { value: string })[] {
  const search = new URL(href).searchParams;
  return CAMPAIGN_PARAMETERS.flatMap((tag) => {
    const value = search.get(tag.parameter)?.trim().toLowerCase() ?? "";
    return FIRST_TOUCH_CAMPAIGN_VALUE.test(value) ? [{ ...tag, value }] : [];
  });
}

interface LandingAnalytics {
  start: (document: Document, hostname: string, screenPath?: string) => () => void;
  startJoin: (document: Document, hostname: string, options: { validInvite: boolean }) => () => void;
  startBillingReturn: (
    document: Document,
    hostname: string,
    options: { cancelled: boolean; kind: BillingReturnKind | undefined },
  ) => () => void;
  trackDownloadSelected: (platform: LandingDownloadPlatform, detected: boolean) => void;
  trackArticleRead: (article: ArticleReference, depth: ArticleReadDepth) => void;
  trackContactFormSubmitted: (topic: string, result: FormResult) => void;
  trackComputerLinkRequested: (result: FormResult) => void;
}

const ignore = () => undefined;
const startNothing = () => ignore;

export const landingAnalytics: LandingAnalytics = {
  start: startNothing,
  startJoin: startNothing,
  startBillingReturn: startNothing,
  trackDownloadSelected: ignore,
  trackArticleRead: ignore,
  trackContactFormSubmitted: ignore,
  trackComputerLinkRequested: ignore,
};
