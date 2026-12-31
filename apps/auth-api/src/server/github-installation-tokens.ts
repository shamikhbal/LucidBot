import {
  GITHUB_ROUTE_EVENTS,
  GITHUB_ROUTE_REPOSITORIES_LIMIT,
  type GitHubRouteRepository,
} from "@openbot/contracts/signal-protocol/github-route";
import { Effect, Option, Result, Schema } from "effect";
import { importPKCS8, SignJWT } from "jose";
import type { GitHubResponseCache } from "./github-response-cache";

type GitHubFetch = (input: string, init: RequestInit) => Promise<Response>;

export interface GitHubInstallationToken {
  installationId: number;
  account: string;
  token: string;
  expiresAt: string;
  repositories: string[];
}

export interface GitHubPublicRepository {
  installationId: number;
  fullName: string;
}

export interface GitHubRepositoryRoute extends GitHubRouteRepository {
  fullName: string;
  events: boolean;
}

export interface GitHubInstallationTokensOptions {
  clientId: string;
  privateKey: string;
  fetch: GitHubFetch;
  now?: () => number;
  responseCache?: GitHubResponseCache;
}

export class GitHubInstallationTokensError extends Schema.TaggedError<GitHubInstallationTokensError>()(
  "GitHubInstallationTokensError",
  { status: Schema.Number, code: Schema.String, message: Schema.String },
) {
  constructor(status: number, code: string, message: string) {
    super({ status, code, message });
  }
}

const GITHUB_API = "https://api.github.com";
const REQUEST_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 100;
const MAX_INSTALLATIONS = 20;
const MAX_REPOSITORY_PAGES = 10;
const MAX_REPOSITORIES_PER_TOKEN = 500;
const USER_ONLY_PERMISSIONS: ReadonlySet<string> = new Set(["administration"]);
const LISTING_TOKEN_MARGIN_MS = 5 * 60_000;
const LISTING_PERMISSIONS = { metadata: "read" } as const;
const PUBLIC_LISTING_CONCURRENCY = 4;
const APP_JWT_LIFETIME_SECONDS = 9 * 60;
const APP_JWT_RENEW_MARGIN_MS = 60_000;
const ACCESS_TOKEN_HEAD = /^\s*\{\s*"token"\s*:\s*"([^"\\]+)"\s*,\s*"expires_at"\s*:\s*"([^"\\]+)"/;
const ACCESS_TOKEN_HEAD_LIMIT = 4096;

const appSchema = Schema.Struct({ id: Schema.Number });
const installationsSchema = Schema.Struct({
  installations: Schema.Array(
    Schema.Struct({
      id: Schema.Number,
      app_id: Schema.Number,
      account: Schema.Struct({ login: Schema.String }),
      events: Schema.optional(Schema.Array(Schema.String)),
      permissions: Schema.optional(Schema.Record(Schema.String, Schema.String)),
    }),
  ),
});
const repositoriesSchema = Schema.Struct({
  total_count: Schema.Number,
  repositories: Schema.Array(
    Schema.Struct({
      id: Schema.Number,
      full_name: Schema.String,
      permissions: Schema.optional(
        Schema.Struct({
          push: Schema.optional(Schema.Boolean),
          maintain: Schema.optional(Schema.Boolean),
          admin: Schema.optional(Schema.Boolean),
        }),
      ),
    }),
  ),
});
const installationRepositoriesSchema = Schema.Struct({
  total_count: Schema.Number,
  repositories: Schema.Array(Schema.Struct({ id: Schema.Number, full_name: Schema.String, private: Schema.Boolean })),
});
const accessTokenSchema = Schema.Struct({ token: Schema.NonEmptyString, expires_at: Schema.String });

type Credential = { kind: "user"; token: string } | { kind: "app" } | { kind: "installation"; token: string };
const APP: Credential = { kind: "app" };

interface WritableRepository {
  id: number;
  fullName: string;
}

type PayloadReader = (response: Response) => Promise<string>;

function readText(response: Response): Promise<string> {
  return response.text();
}

async function readRest(reader: ReadableStreamDefaultReader<Uint8Array>, decoder: TextDecoder, text: string) {
  let rest = text;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return rest + decoder.decode();
    rest += decoder.decode(value, { stream: true });
  }
}

async function readAccessTokenHead(response: Response): Promise<string> {
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (text.length <= ACCESS_TOKEN_HEAD_LIMIT) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    text += decoder.decode(value, { stream: true });
    const head = ACCESS_TOKEN_HEAD.exec(text);
    if (head) {
      await reader.cancel().catch(() => undefined);
      return JSON.stringify({ token: head[1], expires_at: head[2] });
    }
  }
  return readRest(reader, decoder, text);
}

function decodeJson<T>(schema: Schema.Decoder<T>, text: string) {
  return Effect.try(() => JSON.parse(text)).pipe(Effect.flatMap(Schema.decodeUnknownEffect(schema)));
}

function postInit(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function botPermissions(granted: Readonly<Record<string, string>> | undefined): Record<string, string> | null {
  if (!granted) return null;
  const permissions = Object.fromEntries(Object.entries(granted).filter(([name]) => !USER_ONLY_PERMISSIONS.has(name)));
  return Object.keys(permissions).length > 0 ? permissions : null;
}

export class GitHubInstallationTokens {
  readonly #options: GitHubInstallationTokensOptions;
  readonly #now: () => number;
  #key: CryptoKey | null = null;
  #appToken: { jwt: string; expiresAt: number } | null = null;
  #appId: number | null = null;
  readonly #listingTokens = new Map<number, { token: string; expiresAt: number }>();

  constructor(options: GitHubInstallationTokensOptions) {
    this.#options = options;
    this.#now = options.now ?? Date.now;
  }

  readonly issue = Effect.fn("GitHubInstallationTokens.issue")(function* (
    this: GitHubInstallationTokens,
    userToken: string,
  ): Effect.fn.Return<GitHubInstallationToken[], GitHubInstallationTokensError> {
    const appId = yield* this.#readAppId();
    const user: Credential = { kind: "user", token: userToken };
    const { installations } = yield* this.#get(`/user/installations?per_page=${PAGE_SIZE}`, user, installationsSchema);
    const tokens: GitHubInstallationToken[] = [];
    for (const installation of installations.filter((entry) => entry.app_id === appId).slice(0, MAX_INSTALLATIONS)) {
      const permissions = botPermissions(installation.permissions);
      if (!permissions) continue;
      const result = yield* Effect.result(
        this.#issueForInstallation(installation.id, installation.account.login, permissions, user),
      );
      if (Result.isFailure(result)) {
        if (result.failure.code !== "github_failed") return yield* result.failure;
      } else tokens.push(...result.success);
    }
    return tokens;
  }).bind(this);

  readonly repositoryRoutes = Effect.fn("GitHubInstallationTokens.repositoryRoutes")(function* (
    this: GitHubInstallationTokens,
    userToken: string,
    names: readonly string[],
  ): Effect.fn.Return<GitHubRepositoryRoute[], GitHubInstallationTokensError> {
    const wanted = new Set(names.slice(0, GITHUB_ROUTE_REPOSITORIES_LIMIT).map((name) => name.toLowerCase()));
    if (wanted.size === 0) return [];
    const appId = yield* this.#readAppId();
    const user: Credential = { kind: "user", token: userToken };
    const { installations } = yield* this.#get(`/user/installations?per_page=${PAGE_SIZE}`, user, installationsSchema);
    const routes: GitHubRepositoryRoute[] = [];
    const ours = installations
      .filter((entry) => entry.app_id === appId)
      .slice(0, MAX_INSTALLATIONS)
      .map((installation) => ({
        id: installation.id,
        events: installation.events ? GITHUB_ROUTE_EVENTS.every((event) => installation.events?.includes(event)) : true,
      }));
    const reached = new Set<number>();
    for (const installation of ours) {
      if (wanted.size === 0) break;
      const result = yield* Effect.result(
        this.#eachRepository(installation.id, user, (repository) => {
          reached.add(installation.id);
          const name = repository.full_name.toLowerCase();
          if (!wanted.delete(name)) return wanted.size > 0;
          routes.push({
            id: repository.id,
            installationId: installation.id,
            fullName: repository.full_name,
            events: installation.events,
          });
          return wanted.size > 0;
        }),
      );
      if (Result.isFailure(result) && result.failure.code !== "github_failed") return yield* result.failure;
    }
    const unreached = wanted.size === 0 ? [] : ours.filter((installation) => !reached.has(installation.id));
    const related = unreached.length === 0 ? new Set<number>() : yield* this.#relatedInstallations(unreached, user);
    for (const installation of ours) {
      if (wanted.size === 0) break;
      if (!reached.has(installation.id) && !related.has(installation.id)) continue;
      const listed = yield* this.#publicInstallationRepositories(installation.id).pipe(Effect.orElseSucceed(() => []));
      for (const repository of listed) {
        if (!wanted.delete(repository.full_name.toLowerCase())) continue;
        routes.push({
          id: repository.id,
          installationId: installation.id,
          fullName: repository.full_name,
          events: installation.events,
        });
      }
    }
    return routes;
  }).bind(this);

  readonly publicRepositories = Effect.fn("GitHubInstallationTokens.publicRepositories")(function* (
    this: GitHubInstallationTokens,
    userToken: string,
  ): Effect.fn.Return<GitHubPublicRepository[], GitHubInstallationTokensError> {
    const appId = yield* this.#readAppId();
    const user: Credential = { kind: "user", token: userToken };
    const { installations } = yield* this.#get(`/user/installations?per_page=${PAGE_SIZE}`, user, installationsSchema);
    const ours = installations.filter((entry) => entry.app_id === appId).slice(0, MAX_INSTALLATIONS);
    const related = yield* this.#relatedInstallations(ours, user);
    const listed = yield* Effect.forEach(
      ours.filter((installation) => related.has(installation.id)),
      (installation) =>
        this.#publicInstallationRepositories(installation.id).pipe(
          Effect.map((repositories) =>
            repositories.map((repository) => ({ installationId: installation.id, fullName: repository.full_name })),
          ),
          Effect.orElseSucceed((): GitHubPublicRepository[] => []),
        ),
      { concurrency: PUBLIC_LISTING_CONCURRENCY },
    );
    return listed.flat();
  }).bind(this);

  readonly #issueForInstallation = Effect.fn("GitHubInstallationTokens.issueForInstallation")(function* (
    this: GitHubInstallationTokens,
    installationId: number,
    account: string,
    permissions: Readonly<Record<string, string>>,
    user: Credential,
  ): Effect.fn.Return<GitHubInstallationToken[], GitHubInstallationTokensError> {
    const writable = yield* this.#writableRepositories(installationId, user);
    const tokens: GitHubInstallationToken[] = [];
    for (let start = 0; start < writable.length; start += MAX_REPOSITORIES_PER_TOKEN) {
      const part = writable.slice(start, start + MAX_REPOSITORIES_PER_TOKEN);
      const minted = yield* this.#mint(installationId, {
        repository_ids: part.map((repository) => repository.id),
        permissions,
      });
      tokens.push({
        installationId,
        account,
        token: minted.token,
        expiresAt: minted.expires_at,
        repositories: part.map((repository) => repository.fullName),
      });
    }
    return tokens;
  });

  readonly #writableRepositories = Effect.fn("GitHubInstallationTokens.writableRepositories")(function* (
    this: GitHubInstallationTokens,
    installationId: number,
    user: Credential,
  ): Effect.fn.Return<WritableRepository[], GitHubInstallationTokensError> {
    const writable: WritableRepository[] = [];
    yield* this.#eachRepository(installationId, user, (repository) => {
      const permissions = repository.permissions;
      if (permissions?.push || permissions?.maintain || permissions?.admin) {
        writable.push({ id: repository.id, fullName: repository.full_name });
      }
      return true;
    });
    return writable;
  });

  readonly #relatedInstallations = Effect.fn("GitHubInstallationTokens.relatedInstallations")(function* (
    this: GitHubInstallationTokens,
    installations: readonly { id: number }[],
    user: Credential,
  ): Effect.fn.Return<Set<number>, GitHubInstallationTokensError> {
    const related = yield* Effect.forEach(
      installations,
      (installation) =>
        this.#get(`/user/installations/${installation.id}/repositories?per_page=1`, user, repositoriesSchema).pipe(
          Effect.map((answer) => answer.total_count > 0),
          Effect.orElseSucceed(() => false),
        ),
      { concurrency: PUBLIC_LISTING_CONCURRENCY },
    );
    return new Set(installations.filter((_, index) => related[index]).map((installation) => installation.id));
  });

  readonly #publicInstallationRepositories = Effect.fn("GitHubInstallationTokens.publicInstallationRepositories")(
    function* (
      this: GitHubInstallationTokens,
      installationId: number,
    ): Effect.fn.Return<{ id: number; full_name: string }[], GitHubInstallationTokensError> {
      const credential = yield* this.#listingToken(installationId);
      const repositories: { id: number; full_name: string }[] = [];
      for (let page = 1; page <= MAX_REPOSITORY_PAGES; page += 1) {
        const answer = yield* this.#get(
          `/installation/repositories?per_page=${PAGE_SIZE}&page=${page}`,
          credential,
          installationRepositoriesSchema,
        ).pipe(Effect.tapError(() => Effect.sync(() => this.#listingTokens.delete(installationId))));
        for (const repository of answer.repositories)
          if (!repository.private) repositories.push({ id: repository.id, full_name: repository.full_name });
        if (answer.repositories.length < PAGE_SIZE || page * PAGE_SIZE >= answer.total_count) break;
      }
      return repositories;
    },
  );

  readonly #listingToken = Effect.fn("GitHubInstallationTokens.listingToken")(function* (
    this: GitHubInstallationTokens,
    installationId: number,
  ): Effect.fn.Return<Credential, GitHubInstallationTokensError> {
    const cached = this.#listingTokens.get(installationId);
    if (cached && cached.expiresAt - this.#now() > LISTING_TOKEN_MARGIN_MS)
      return { kind: "installation", token: cached.token };
    const minted = yield* this.#mint(installationId, { permissions: LISTING_PERMISSIONS });
    this.#listingTokens.set(installationId, { token: minted.token, expiresAt: Date.parse(minted.expires_at) });
    return { kind: "installation", token: minted.token };
  });

  readonly #eachRepository = Effect.fn("GitHubInstallationTokens.eachRepository")(function* (
    this: GitHubInstallationTokens,
    installationId: number,
    user: Credential,
    visit: (repository: (typeof repositoriesSchema.Type)["repositories"][number]) => boolean,
  ): Effect.fn.Return<void, GitHubInstallationTokensError> {
    for (let page = 1; page <= MAX_REPOSITORY_PAGES; page += 1) {
      const answer = yield* this.#get(
        `/user/installations/${installationId}/repositories?per_page=${PAGE_SIZE}&page=${page}`,
        user,
        repositoriesSchema,
      );
      for (const repository of answer.repositories) if (!visit(repository)) return;
      if (answer.repositories.length < PAGE_SIZE || page * PAGE_SIZE >= answer.total_count) return;
    }
  });

  readonly #readAppId = Effect.fn("GitHubInstallationTokens.readAppId")(function* (
    this: GitHubInstallationTokens,
  ): Effect.fn.Return<number, GitHubInstallationTokensError> {
    this.#appId ??= (yield* this.#get("/app", APP, appSchema)).id;
    return this.#appId;
  });

  readonly #appJwt = Effect.fn("GitHubInstallationTokens.appJwt")(function* (
    this: GitHubInstallationTokens,
  ): Effect.fn.Return<string, GitHubInstallationTokensError> {
    this.#key ??= yield* Effect.tryPromise({
      try: () => importPKCS8(this.#options.privateKey, "RS256"),
      catch: () =>
        new GitHubInstallationTokensError(
          503,
          "github_app_unavailable",
          "The LucidBot GitHub App key is not a PKCS #8 key.",
        ),
    });
    const key = this.#key;
    const now = this.#now();
    const cached = this.#appToken;
    if (cached && cached.expiresAt - now > APP_JWT_RENEW_MARGIN_MS) return cached.jwt;
    const seconds = Math.floor(now / 1000);
    const expiresAtSeconds = seconds + APP_JWT_LIFETIME_SECONDS;
    const jwt = yield* Effect.tryPromise({
      try: () =>
        new SignJWT({})
          .setProtectedHeader({ alg: "RS256", typ: "JWT" })
          .setIssuer(this.#options.clientId)
          .setIssuedAt(seconds - 60)
          .setExpirationTime(expiresAtSeconds)
          .sign(key),
      catch: () =>
        new GitHubInstallationTokensError(
          503,
          "github_app_unavailable",
          "The LucidBot GitHub App could not sign a request.",
        ),
    });
    this.#appToken = { jwt, expiresAt: expiresAtSeconds * 1000 };
    return jwt;
  });

  #get<T>(
    path: string,
    credential: Credential,
    schema: Schema.Decoder<T>,
  ): Effect.Effect<T, GitHubInstallationTokensError> {
    return this.#request(path, credential, { method: "GET" }, schema);
  }

  #mint(
    installationId: number,
    body: unknown,
  ): Effect.Effect<typeof accessTokenSchema.Type, GitHubInstallationTokensError> {
    return this.#request(
      `/app/installations/${installationId}/access_tokens`,
      APP,
      postInit(body),
      accessTokenSchema,
      readAccessTokenHead,
    );
  }

  readonly #request = Effect.fn("GitHubInstallationTokens.request")(function* <T>(
    this: GitHubInstallationTokens,
    path: string,
    credential: Credential,
    init: RequestInit,
    schema: Schema.Decoder<T>,
    read: PayloadReader = readText,
    revalidate = true,
  ): Effect.fn.Return<T, GitHubInstallationTokensError> {
    const route = path.split("?")[0];
    const invalidResponse = () =>
      new GitHubInstallationTokensError(502, "github_failed", `GitHub sent an unexpected answer for ${route}.`);
    const cache = credential.kind === "user" && init.method === "GET" ? this.#options.responseCache : undefined;
    const cacheKey = credential.kind === "user" ? `${credential.token}\u0000${path}` : "";
    const cached = cache && revalidate ? yield* cache.get(cacheKey) : null;
    const authorization = credential.kind === "app" ? `Bearer ${yield* this.#appJwt()}` : `token ${credential.token}`;
    const response = yield* Effect.tryPromise({
      try: (signal) =>
        this.#options.fetch(`${GITHUB_API}${path}`, {
          ...init,
          headers: {
            ...init.headers,
            Accept: "application/vnd.github+json",
            Authorization: authorization,
            "User-Agent": "LucidBot",
            "X-GitHub-Api-Version": "2022-11-28",
            ...(cached ? { "If-None-Match": cached.etag } : {}),
          },
          signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
        }),
      catch: () => new GitHubInstallationTokensError(502, "github_unreachable", "GitHub did not answer."),
    });
    if (response.status === 401) {
      if (credential.kind === "app") this.#appToken = null;
      return yield* credential.kind === "user"
        ? new GitHubInstallationTokensError(401, "github_unauthorized", "GitHub refused the GitHub sign-in.")
        : new GitHubInstallationTokensError(
            503,
            "github_app_unavailable",
            "GitHub refused the LucidBot GitHub App key.",
          );
    }
    if (cached && response.status === 304) {
      yield* Effect.tryPromise(() => response.body?.cancel() ?? Promise.resolve()).pipe(Effect.ignore);
      const known = yield* decodeJson(schema, cached.value).pipe(Effect.option);
      if (Option.isSome(known)) return known.value;
      return yield* this.#request(path, credential, init, schema, read, false);
    }
    if (!response.ok)
      return yield* new GitHubInstallationTokensError(
        502,
        "github_failed",
        `GitHub refused ${route} (HTTP ${response.status}).`,
      );
    const text = yield* Effect.tryPromise({ try: () => read(response), catch: invalidResponse });
    const value = yield* decodeJson(schema, text).pipe(Effect.mapError(invalidResponse));
    const etag = response.headers.get("ETag");
    if (cache && etag) yield* cache.put(cacheKey, { etag, value: JSON.stringify(value) });
    return value;
  });
}
