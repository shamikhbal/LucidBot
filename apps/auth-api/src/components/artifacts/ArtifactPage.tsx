import type { ArtifactPageText } from "../transactional/page-text";
import { TransactionalPage } from "../transactional/TransactionalPage";
import { Button } from "../ui/button";

export function ArtifactPage(props: { gone: boolean; lang: string; text: ArtifactPageText }) {
  return (
    <TransactionalPage titleId="artifact-unavailable-title" lang={props.lang}>
      <h1 id="artifact-unavailable-title">{props.text.unavailableTitle}</h1>
      <p class="join-card-copy">{props.gone ? props.text.goneBody : props.text.missingBody}</p>
      <div class="join-card-actions join-card-actions-single">
        <Button href="/app" variant="primary" size="lg" icon="open">
          {props.text.home}
        </Button>
      </div>
    </TransactionalPage>
  );
}
