import { createFileRoute } from "@tanstack/solid-router";
import { Effect } from "effect";
import { runApiResponse } from "../../../server/effect-runtime";
import { buyGoogleAppsCredits, readGoogleAppsCredits } from "../../../server/google-apps-credits";
import {
  creditMediaErrorResponse,
  creditsOffResponse,
  json,
  requestGoogleAppsCredits,
} from "../../../server/request-auth";

export const Route = createFileRoute("/v1/google-apps/credits")({
  server: {
    handlers: {
      GET: ({ request }) =>
        runApiResponse(
          Effect.gen(function* () {
            return json(yield* readGoogleAppsCredits(request, requestGoogleAppsCredits()));
          }),
          creditMediaErrorResponse,
        ),
      POST: ({ request }) =>
        runApiResponse(
          Effect.gen(function* () {
            const off = creditsOffResponse();
            if (off) return off;
            return json(yield* buyGoogleAppsCredits(request, requestGoogleAppsCredits()));
          }),
          creditMediaErrorResponse,
        ),
    },
  },
});
