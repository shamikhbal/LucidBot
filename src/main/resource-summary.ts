import { AGENT_PROVIDERS, type AgentProviderId } from "@openbot/contracts/agent-providers";
import { Schema } from "effect";

const PROCESS_GROUPS = [
  "main",
  "window",
  "browser_tab",
  "gpu",
  "database_host",
  "voice_host",
  "utility_other",
] as const;
export type ProcessGroup = (typeof PROCESS_GROUPS)[number];

const RESOURCE_PROVIDERS = [...AGENT_PROVIDERS, "local_server", "other"] as const;
export type ResourceProvider = (typeof RESOURCE_PROVIDERS)[number];

export const GONE_REASONS = ["crashed", "oom", "killed", "abnormal_exit", "launch_failed", "other"] as const;
export type GoneReason = (typeof GONE_REASONS)[number];

const CHILD_TYPES = ["gpu", "database_host", "voice_host", "network", "utility_other", "other"] as const;
export type ChildType = (typeof CHILD_TYPES)[number];

const LOOP_PHASES = ["startup", "resume", "first_hour", "later"] as const;
export type LoopPhase = (typeof LOOP_PHASES)[number];
const LOOP_SETTLE_MS = 2 * 60_000;
const LOOP_FIRST_HOUR_MS = 60 * 60_000;

export const MAIN_LOOP_STALL_MS = 1_000;

export const SLOW_DATABASE_STATEMENT_MS = 100;

const RAM_CLASSES = ["le8", "16", "32", "64", "gt64"] as const;
const CPU_CLASSES = ["le4", "le8", "le12", "le16", "gt16"] as const;
const ARCHITECTURES = ["arm64", "x64", "other"] as const;
const HOST_KINDS = ["desktop", "server"] as const;

export interface DeviceClass {
  ramClass: (typeof RAM_CLASSES)[number];
  cpuClass: (typeof CPU_CLASSES)[number];
  arch: (typeof ARCHITECTURES)[number];
  hostKind: (typeof HOST_KINDS)[number];
}

export function deviceClass(input: {
  totalMemoryBytes: number;
  cpuCount: number;
  arch: string;
  server: boolean;
}): DeviceClass {
  const gb = input.totalMemoryBytes / 1024 ** 3;
  const ramClass = gb <= 8.5 ? "le8" : gb <= 16.5 ? "16" : gb <= 32.5 ? "32" : gb <= 64.5 ? "64" : "gt64";
  const cores = input.cpuCount;
  const cpuClass = cores <= 4 ? "le4" : cores <= 8 ? "le8" : cores <= 12 ? "le12" : cores <= 16 ? "le16" : "gt16";
  const arch = input.arch === "arm64" || input.arch === "x64" ? input.arch : "other";
  return { ramClass, cpuClass, arch, hostKind: input.server ? "server" : "desktop" };
}

export interface OsProcess {
  pid: number;
  ppid: number;
  rssKb: number;
  cpuSeconds: number;
  command: string;
}

export function parsePsOutput(text: string): OsProcess[] {
  const processes: OsProcess[] = [];
  for (const line of text.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.+?)\s*$/u.exec(line);
    if (!match) continue;
    const [, pid, ppid, rss, time, command] = match;
    const cpuSeconds = parseCpuTime(time ?? "");
    if (cpuSeconds === null || !command) continue;
    processes.push({ pid: Number(pid), ppid: Number(ppid), rssKb: Number(rss), cpuSeconds, command });
  }
  return processes;
}

const LINUX_CLOCK_TICKS_PER_SECOND = 100;

export function parseLinuxProcStat(text: string, pageKb: number): OsProcess | null {
  const open = text.indexOf("(");
  const close = text.lastIndexOf(")");
  if (open < 1 || close < open) return null;
  const pid = Number(text.slice(0, open).trim());
  const command = text.slice(open + 1, close);
  const fields = text
    .slice(close + 1)
    .trim()
    .split(/\s+/u);
  const ppid = Number(fields[1]);
  const userTicks = Number(fields[11]);
  const systemTicks = Number(fields[12]);
  const rssPages = Number(fields[21]);
  if (
    !Number.isInteger(pid) ||
    !Number.isInteger(ppid) ||
    !Number.isFinite(userTicks) ||
    !Number.isFinite(systemTicks) ||
    !Number.isFinite(rssPages) ||
    !command
  )
    return null;
  return {
    pid,
    ppid,
    rssKb: Math.max(0, rssPages) * pageKb,
    cpuSeconds: Math.floor((userTicks + systemTicks) / LINUX_CLOCK_TICKS_PER_SECOND),
    command,
  };
}

function parseCpuTime(text: string): number | null {
  const [days, clock] = text.includes("-") ? text.split("-", 2) : ["0", text];
  const parts = (clock ?? "").split(":");
  if (parts.length === 0 || parts.length > 3) return null;
  let seconds = 0;
  for (const part of parts) {
    const value = Number(part);
    if (!Number.isFinite(value) || value < 0 || part === "") return null;
    seconds = seconds * 60 + value;
  }
  const dayCount = Number(days);
  if (!Number.isInteger(dayCount) || dayCount < 0) return null;
  return dayCount * 86_400 + seconds;
}

const PROVIDER_EXECUTABLES = new Map<string, AgentProviderId>([
  ["claude", "claude"],
  ["codex", "codex"],
  ["opencode", "opencode"],
  ["grok", "grok"],
]);

function executableProvider(command: string): AgentProviderId | undefined {
  const name = command
    .split(/[\\/]/u)
    .at(-1)
    ?.toLowerCase()
    .replace(/\.exe$/u, "");
  return name ? PROVIDER_EXECUTABLES.get(name) : undefined;
}

export interface ProviderTreeUsage {
  provider: ResourceProvider;
  rssMb: number;
  cpuPct: number | null;
  processCount: number;
}

export function providerTrees(input: {
  processes: readonly OsProcess[];
  rootPid: number;
  excludedPids: ReadonlySet<number>;
  registry: ReadonlyMap<number, ResourceProvider>;
  previousCpuSeconds: ReadonlyMap<number, number> | null;
  elapsedSeconds: number;
}): { usage: ProviderTreeUsage[]; cpuSeconds: Map<number, number> } {
  const children = new Map<number, OsProcess[]>();
  for (const process of input.processes) {
    const siblings = children.get(process.ppid);
    if (siblings) siblings.push(process);
    else children.set(process.ppid, [process]);
  }
  const totals = new Map<ResourceProvider, { rssKb: number; cpuSeconds: number; count: number }>();
  const cpuSeconds = new Map<number, number>();
  const stack: { process: OsProcess; inherited: ResourceProvider | undefined }[] = (
    children.get(input.rootPid) ?? []
  ).map((process) => ({ process, inherited: undefined }));
  const visited = new Set<number>();
  while (stack.length > 0) {
    const next = stack.pop();
    if (!next) break;
    const { process } = next;
    if (visited.has(process.pid) || input.excludedPids.has(process.pid)) continue;
    visited.add(process.pid);
    const provider = input.registry.get(process.pid) ?? next.inherited ?? executableProvider(process.command);
    const key: ResourceProvider = provider ?? "other";
    const previous = input.previousCpuSeconds?.get(process.pid);
    const usedSeconds = Math.max(0, process.cpuSeconds - (previous ?? 0));
    const total = totals.get(key) ?? { rssKb: 0, cpuSeconds: 0, count: 0 };
    total.rssKb += process.rssKb;
    total.cpuSeconds += usedSeconds;
    total.count += 1;
    totals.set(key, total);
    cpuSeconds.set(process.pid, process.cpuSeconds);
    for (const child of children.get(process.pid) ?? []) stack.push({ process: child, inherited: provider });
  }
  const measured = input.previousCpuSeconds !== null && input.elapsedSeconds > 0;
  return {
    usage: [...totals].map(([provider, total]) => ({
      provider,
      rssMb: total.rssKb / 1024,
      cpuPct: measured ? (total.cpuSeconds / input.elapsedSeconds) * 100 : null,
      processCount: total.count,
    })),
    cpuSeconds,
  };
}

const Counts = Schema.Record(Schema.String, Schema.Finite);

const ResourceDaySchema = Schema.Struct({
  day: Schema.String,
  samples: Schema.Finite,
  providerTreeSupported: Schema.Boolean,
  histograms: Schema.Record(Schema.String, Counts),
  peaks: Counts,
  counters: Counts,
  mainLoopPeak: Schema.optionalKey(Schema.Struct({ phase: Schema.String, turnActive: Schema.Boolean })),
});
export interface ResourceDay {
  day: string;
  samples: number;
  providerTreeSupported: boolean;
  histograms: Record<string, Record<string, number>>;
  peaks: Record<string, number>;
  counters: Record<string, number>;
  mainLoopPeak?: { phase: string; turnActive: boolean };
}

const ResourceSummaryFile = Schema.Struct({
  version: Schema.Literal(1),
  current: ResourceDaySchema,
  previous: Schema.NullOr(ResourceDaySchema),
});
export const decodeResourceSummaryFile = Schema.decodeUnknownOption(ResourceSummaryFile);

export function emptyDay(day: string): ResourceDay {
  return { day, samples: 0, providerTreeSupported: true, histograms: {}, peaks: {}, counters: {} };
}

export function quantize(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value < 100) return Math.round(value);
  const step = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / step) * step;
}

export function recordValue(day: ResourceDay, metric: string, value: number, count = 1): void {
  if (!Number.isFinite(value) || value < 0 || count < 1) return;
  const histogram = day.histograms[metric] ?? {};
  const key = String(quantize(value));
  histogram[key] = (histogram[key] ?? 0) + count;
  day.histograms[metric] = histogram;
  recordPeak(day, metric, value);
}

export function recordPeak(day: ResourceDay, metric: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) return;
  day.peaks[metric] = Math.max(day.peaks[metric] ?? 0, value);
}

export function addCount(day: ResourceDay, counter: string, amount = 1): void {
  day.counters[counter] = (day.counters[counter] ?? 0) + amount;
}

export function recordCommitDurations(day: ResourceDay, durations: readonly number[]): void {
  if (durations.length === 0) return;
  for (const duration of durations) recordValue(day, METRIC.databaseCommit, duration);
  addCount(day, COUNTER.databaseCommits, durations.length);
  addCount(day, COUNTER.databaseSlowCommits, durations.filter((ms) => ms > SLOW_DATABASE_STATEMENT_MS).length);
}

function percentile(day: ResourceDay, metric: string, fraction: number): number | undefined {
  const histogram = day.histograms[metric];
  if (!histogram) return undefined;
  const entries = Object.entries(histogram)
    .map(([value, count]) => [Number(value), count] as const)
    .sort(([left], [right]) => left - right);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) return undefined;
  const rank = Math.ceil(total * fraction);
  let seen = 0;
  for (const [value, count] of entries) {
    seen += count;
    if (seen >= rank) return value;
  }
  return entries.at(-1)?.[0];
}

export const METRIC = {
  rss: (target: string) => `rss_mb.${target}`,
  cpu: (target: string) => `cpu_pct.${target}`,
  privateMemory: (target: string) => `private_mb.${target}`,
  providerRss: (provider: ResourceProvider) => `rss_mb.provider.${provider}`,
  providerCpu: (provider: ResourceProvider) => `cpu_pct.provider.${provider}`,
  mainLoop: "loop_ms.main",
  database: "db_ms",
  databaseCommit: "db_commit_ms.main",
  rendererInput: "renderer_input_ms",
  mainJsHeap: "js_heap_mb.main",
  windowJsHeap: "js_heap_mb.window",
  windowJsHeapTotal: "js_heap_total_mb.window",
  windowDomHeap: "dom_heap_mb.window",
  windowArrayBuffers: "array_buffer_mb.window",
  windowDomNodes: "count.window_dom_nodes",
  activeTurns: "count.active_turns",
  browserTabs: "count.browser_tabs",
  providerProcesses: "count.provider_processes",
} as const;

export const COUNTER = {
  rendererGone: "gone.renderer",
  windowGone: "gone.window",
  childGone: "gone.child",
  childType: (type: ChildType) => `gone.child_type.${type}`,
  mainLoopStall: "loop.stalls",
  goneReason: (reason: GoneReason) => `gone.reason.${reason}`,
  databaseRequests: "db.requests",
  databaseSlow: "db.slow",
  databaseCommits: "db.commits.main",
  databaseSlowCommits: "db.slow_commits.main",
  rendererLongTasks: "renderer.long_tasks",
} as const;

export function loopPhase(windowStartedAtMs: number, resumedAtMs: number | null): LoopPhase {
  if (windowStartedAtMs < LOOP_SETTLE_MS) return "startup";
  if (resumedAtMs !== null && windowStartedAtMs - resumedAtMs < LOOP_SETTLE_MS) return "resume";
  return windowStartedAtMs < LOOP_FIRST_HOUR_MS ? "first_hour" : "later";
}

export function goneReason(reason: string): GoneReason | null {
  switch (reason) {
    case "clean-exit":
      return null;
    case "crashed":
    case "oom":
    case "killed":
      return reason;
    case "abnormal-exit":
      return "abnormal_exit";
    case "launch-failed":
      return "launch_failed";
    default:
      return "other";
  }
}

export class StatementTimings {
  #durations: number[] = [];

  record(durationMs: number): void {
    if (this.#durations.length >= 10_000) return;
    this.#durations.push(durationMs);
  }

  drain(): number[] {
    const durations = this.#durations;
    this.#durations = [];
    return durations;
  }
}

export function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function summarizeDay(day: ResourceDay) {
  return {
    day: day.day,
    samples: day.samples,
    providerTreeSupported: day.providerTreeSupported,
    metrics: Object.fromEntries(
      Object.keys(day.histograms)
        .sort()
        .map((metric) => [
          metric,
          {
            p50: percentile(day, metric, 0.5) ?? 0,
            p95: percentile(day, metric, 0.95) ?? 0,
            max: Math.round((day.peaks[metric] ?? 0) * 10) / 10,
          },
        ]),
    ),
    counters: { ...day.counters },
  };
}
