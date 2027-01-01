const APP = "/app";
const REPOSITORY = "https://github.com/shamikhbal/LucidBot";
const TERMS = `${REPOSITORY}#readme`;

const LOCALES = [
  ...["ar", "cs", "de", "es", "fr", "he", "id", "it", "ja"],
  ...["ko", "nl", "pl", "pt", "ru", "th", "tr", "uz", "zh"],
];
const OPENBOT_PAGES = [
  ...["", "app-preview", "brand", "branding", "changelog", "chrome-extension", "compare", "contact", "credits"],
  ...[
    "for",
    "guides",
    "llms.txt",
    "llms-full.txt",
    "news",
    "pricing",
    "providers",
    "report-site",
    "sitemap.xml",
    "teams",
  ],
];
const OPENBOT_AGREEMENTS = [
  ...["cla", "commercial-license", "commerciallicense", "dpa"],
  ...["openbot-cla.pdf", "privacy", "privacy-policy", "terms"],
];

/**
 * OpenBot's own website is part of the built Worker. This service does not show it: the key is the first part of the
 * path, and the value is the address that answers for it.
 */
export const MOVED_PAGES: Readonly<Record<string, string>> = {
  ...Object.fromEntries([...OPENBOT_PAGES, ...LOCALES].map((page) => [page, APP])),
  ...Object.fromEntries(OPENBOT_AGREEMENTS.map((page) => [page, TERMS])),
};

export const OPENBOT_PICTURES: string[] = ["audience", "email", "openbot-demo.png", "openbot-social.png", "social"];
