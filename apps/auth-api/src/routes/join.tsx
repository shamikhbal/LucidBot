import { createFileRoute } from "@tanstack/solid-router";
import { JoinPage } from "../components/landing/JoinPage";
import { joinPageText } from "../components/transactional/page-text";
import { ownPageMeta } from "../lib/own-page-meta";
import { loadPageText } from "../lib/page-text";
import { PRIVATE_PAGE_HEADERS, PRIVATE_PAGE_META } from "../lib/private-page";

export const Route = createFileRoute("/join")({
  loader: ({ context }) => loadPageText(context.locale, joinPageText),
  head: ({ match, loaderData }) => {
    const text = loaderData?.text;
    if (!text) return { meta: [...PRIVATE_PAGE_META] };
    const url = new URL("/join", match.context.siteUrl).toString();
    return { meta: [...ownPageMeta(url, text), ...PRIVATE_PAGE_META] };
  },
  headers: () => PRIVATE_PAGE_HEADERS,
  component: Join,
});

function Join() {
  const page = Route.useLoaderData();
  return <JoinPage lang={page().lang} text={page().text} />;
}
