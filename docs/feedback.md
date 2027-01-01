# Automatic bug reports

In LucidBot, `send_feedback` gives a link to a filled GitHub issue form of the fork. The user checks
and submits the form. LucidBot does not post, comment on or withdraw a report, and its account service
has no route for reports. A card of a report from an older chat keeps its last state.

An agent can offer a report in a user chat.
A tool failure, delayed delivery or sign-in request alone does not establish a bug.
The agent checks for a fault in OpenBot or its recovery. It must not repeat a payment,
write or send to reproduce a fault. A single crash or risk of lost work can be sufficient.

OpenBot checks recent chat activity. It can identify repeated tool errors, a later successful
call, delivery failures, messages in the queue for at least 10 minutes and repeated reply
failures. These observations cannot detect every missing recording, lost message or provider
fault. They do not start a background model session.

## Quality review

Run `bun scripts/feedback-quality.ts YYYY-MM-DD` with a signed-in GitHub CLI.
Use the first UTC date of a seven-day period. The script reads issues with all three labels
`from-app`, `agent-reported` and `bug`. It saves counts in
`.openbot-build/feedback-quality/YYYY-MM-DD.json`. GitHub Search limits a run to 1,000 issues.
The no-reply count uses the text of the last comment on issues closed as not planned.

Compare weeks at the same time after each week ends. Count duplicate closures, requests
that timed out and reports that include steps, the app, frequency and prior behavior.
The presence of a field does not show that the answer is correct. If the user saw the
problem twice, record two occurrences. Only give an attempt total when the user or a
direct observation establishes it.

For a false positive estimate, review a random sample from each week. Classify each report
as a confirmed OpenBot fault, a confirmed external or expected result, or unresolved.
Record duplicates separately. A duplicate can describe a real fault. A timeout is inconclusive.
Report the sample size and unresolved count with the estimate. To check for missed faults,
also replay known failures and compare with reports that users filed themselves.
GitHub cannot show faults that nobody reported.

Run `bun run test:messaging-owner-card` for the local agent and approval flow.
It does not publish an issue.
