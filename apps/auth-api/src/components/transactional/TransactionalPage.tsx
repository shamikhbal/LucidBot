import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { OwnSiteFooter, OwnSiteHeader } from "../landing/OwnSiteFrame";

export interface TransactionalPageProps {
  titleId: string;
  layout?: "message" | "form";
  class?: string;
  lang?: string;
  bare?: boolean;
  children: JSX.Element;
}

export function TransactionalPage(props: TransactionalPageProps) {
  return (
    <div class="landing-page transactional-page">
      <Show when={!props.bare}>
        <OwnSiteHeader />
      </Show>
      <main class="transactional-main" lang={props.lang}>
        <section
          class={props.class ? `join-card transactional-card ${props.class}` : "join-card transactional-card"}
          data-layout={props.layout ?? "message"}
          aria-labelledby={props.titleId}
        >
          {props.children}
        </section>
      </main>
      <Show when={!props.bare}>
        <OwnSiteFooter />
      </Show>
    </div>
  );
}
