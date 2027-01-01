import { AppLogo } from "@openbot/brand";
import { EXTERNAL_LINK_REL, LUCIDBOT_LINKS } from "../../lib/landing-links";
import { Button } from "../ui/button";
import { useSiteChrome } from "./SiteText";

export function OwnSiteHeader() {
  const chrome = useSiteChrome();
  return (
    <header class="landing-header own-site-header" lang={chrome().lang}>
      <a class="landing-brand" href="/app" aria-label={chrome().text.home}>
        <AppLogo variant="production" class="landing-brand-logo" />
        <span>LucidBot</span>
      </a>
      <Button href="/app" variant="primary" size="sm" icon="arrow-right">
        {chrome().text.app}
      </Button>
    </header>
  );
}

export function OwnSiteFooter() {
  const chrome = useSiteChrome();
  const text = () => chrome().text.footer;
  return (
    <footer class="landing-footer" data-slot="landing-footer" lang={chrome().lang}>
      <div class="landing-footer-inner">
        <div class="landing-footer-bottom own-site-footer">
          <p lang="en" dir="ltr">
            LucidBot is an independent fork of OpenBot. It is not affiliated with OpenBot, and the OpenBot project does
            not endorse it.
          </p>
          <nav class="landing-footer-meta" aria-label={text().navigation}>
            <a href={LUCIDBOT_LINKS.license} target="_blank" rel={EXTERNAL_LINK_REL}>
              {text().links.license}
            </a>
            <a href={LUCIDBOT_LINKS.notice} target="_blank" rel={EXTERNAL_LINK_REL}>
              NOTICE
            </a>
            <a href={LUCIDBOT_LINKS.repository} target="_blank" rel={EXTERNAL_LINK_REL}>
              {text().links.sourceCode}
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
