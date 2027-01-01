import { OwnSiteFooter, OwnSiteHeader } from "../landing/OwnSiteFrame";
import { Button } from "../ui/button";
import "./AgentTemplate.css";

export function AgentTemplateNotSharedPage() {
  return (
    <div class="landing-page agent-share-page">
      <OwnSiteHeader />

      <main class="agent-share-main">
        <div class="landing-hero-grid" aria-hidden="true" />
        <section class="agent-share-card" aria-labelledby="agent-share-gone-title">
          <div class="agent-share-body">
            <h1 class="agent-share-name" id="agent-share-gone-title">
              This agent is no longer shared
            </h1>
            <p class="agent-share-gone-copy">
              The person who shared it stopped sharing it, or the link is not correct. Ask them for a new link.
            </p>
            <div class="agent-share-gone-actions">
              <Button href="/app" variant="primary" size="lg" icon="open">
                Open LucidBot
              </Button>
              <Button href="/download" variant="secondary" size="lg" icon="download">
                Download LucidBot
              </Button>
            </div>
          </div>
        </section>
      </main>

      <OwnSiteFooter />
    </div>
  );
}
