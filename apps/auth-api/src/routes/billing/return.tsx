import { AppLogo } from "@openbot/brand";
import { isDynamicRecord, isOneOf } from "@openbot/contracts/runtime-values";
import { createFileRoute } from "@tanstack/solid-router";
import { onSettled, Show } from "solid-js";
import { billingReturnText } from "../../components/transactional/page-text";
import { TransactionalPage } from "../../components/transactional/TransactionalPage";
import { BILLING_RETURN_KINDS, type BillingReturnKind, landingAnalytics } from "../../lib/analytics";
import { loadPageText } from "../../lib/page-text";
import { PRIVATE_PAGE_HEADERS } from "../../lib/private-page";

export const Route = createFileRoute("/billing/return")({
  headers: () => PRIVATE_PAGE_HEADERS,
  validateSearch: (value): { cancelled?: true; kind?: BillingReturnKind } => {
    if (!isDynamicRecord(value)) return {};
    const cancelled = value.cancelled === 1 || value.cancelled === "1" || value.cancelled === true;
    return {
      ...(cancelled ? { cancelled: true } : {}),
      ...(isOneOf(BILLING_RETURN_KINDS, value.kind) ? { kind: value.kind } : {}),
    };
  },
  loader: ({ context }) => loadPageText(context.locale, billingReturnText),
  head: ({ loaderData }) => ({
    meta: [
      ...(loaderData ? [{ title: loaderData.text.pageTitle }] : []),
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: BillingReturn,
});

function BillingReturn() {
  const search = Route.useSearch();
  const page = Route.useLoaderData();
  const text = () => page().text;
  onSettled(() =>
    landingAnalytics.startBillingReturn(document, window.location.hostname, {
      cancelled: search().cancelled === true,
      kind: search().kind,
    }),
  );
  return (
    <TransactionalPage titleId="billing-return-title" lang={page().lang}>
      <AppLogo variant="production" class="join-card-logo" />
      <Show
        when={search().cancelled}
        fallback={
          <>
            <h1 id="billing-return-title">{text().updatedTitle}</h1>
            <p class="join-card-copy">{text().updatedBody}</p>
          </>
        }
      >
        <h1 id="billing-return-title">{text().cancelledTitle}</h1>
        <p class="join-card-copy">{text().cancelledBody}</p>
      </Show>
    </TransactionalPage>
  );
}
