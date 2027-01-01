export function ownPageMeta(url: string, head: { title: string; description: string }) {
  return [
    { title: head.title },
    { name: "description", content: head.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "LucidBot" },
    { property: "og:url", content: url },
    { property: "og:title", content: head.title },
    { property: "og:description", content: head.description },
  ];
}
