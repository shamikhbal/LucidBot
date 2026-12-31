import { Effect } from "effect";
import { expect, it } from "vitest";
import { mailCheckFor } from "../src/server/mail-domain";

it("accepts only the listed addresses when the server has a sign-in list", async () => {
  const accepts = mailCheckFor({
    SIGN_IN_ALLOWED_EMAILS: "Owner@Example.com, second@example.com",
    AUTH_EXPOSE_DEVELOPMENT_CODE: "true",
  });

  await expect(Effect.runPromise(accepts("owner@example.com"))).resolves.toBe(true);
  await expect(Effect.runPromise(accepts("second@example.com"))).resolves.toBe(true);
  await expect(Effect.runPromise(accepts("stranger@example.com"))).resolves.toBe(false);
});

it("refuses every address when the sign-in list is empty", async () => {
  await expect(Effect.runPromise(mailCheckFor({ SIGN_IN_ALLOWED_EMAILS: "" })("owner@example.com"))).resolves.toBe(
    false,
  );
});
