import { AppError } from "@/server/lib/errors";
import {
  resolveMonidRoute,
  taskGetRunId,
  type MonidRoute,
} from "./monid-routing";
import { jsonWithMonidSource } from "./monid-response";
import {
  completedTask,
  dataforseoResponse,
  pendingTask,
  providerErrorResponse,
  taskPath,
} from "./monid-envelope";
import { isJsonRecord, type JsonRecord, type MonidRun } from "./monid-types";
const DATAFORSEO_BASE = "https://api.dataforseo.com";
const MONID_BASE = "https://api.monid.ai";
const POLL_DELAYS_MS = [1_000, 2_000, 4_000, 6_000, 8_000, 10_000];
// The gateway can return an HTML 502 when too many paid Monid runs start at
// once. Queue batches run inside five-minute Workflow steps, so two-at-a-time
// is safer than using the live-call concurrency.
const MONID_RUN_CONCURRENCY = 2;

const TERMINAL_STATUSES = new Set([
  "COMPLETED",
  "FAILED",
  "BLOCKED",
  "STOPPED",
  "TIMED_OUT",
]);

function rawUrl(input: RequestInfo | URL): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : input.url;
}

function withoutDataforseoQueueFields(value: unknown): JsonRecord {
  if (!isJsonRecord(value)) return {};
  const {
    tag: _tag,
    priority: _priority,
    pingback_url: _pingbackUrl,
    postback_url: _postbackUrl,
    postback_data: _postbackData,
    // Supported by DataForSEO's queue endpoint but not by Monid's live
    // google-organic contract. Monid validates additional properties before
    // creating a run, so forwarding this makes every rank-check task fail.
    resolve_poisoned_results: _resolvePoisonedResults,
    ...body
  } = value;
  return body;
}

async function parsedResponse(response: Response): Promise<MonidRun> {
  const text = await response.text();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      `Monid returned non-JSON HTTP ${response.status}`,
      { provider: "monid", providerStatus: String(response.status) },
    );
  }
  if (!isJsonRecord(value)) {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Monid returned invalid JSON", {
      provider: "monid",
      providerStatus: String(response.status),
    });
  }
  return value;
}

function monidFailureResponse(response: Response, body: MonidRun): Response {
  const headers = new Headers(response.headers);
  headers.set("x-openseo-data-source", "monid");
  return new Response(JSON.stringify(body), {
    status: response.status,
    headers,
  });
}

async function startRun(
  monidFetch: typeof fetch,
  endpoint: string,
  input: JsonRecord,
  signal?: AbortSignal | null,
): Promise<MonidRun | Response> {
  const response = await monidFetch(`${MONID_BASE}/v1/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "dataforseo", endpoint, input }),
    signal,
  });
  const body = await parsedResponse(response);
  return response.ok ? body : monidFailureResponse(response, body);
}

async function getRun(
  monidFetch: typeof fetch,
  runId: string,
  signal?: AbortSignal | null,
): Promise<MonidRun | Response> {
  const response = await monidFetch(
    `${MONID_BASE}/v1/runs/${encodeURIComponent(runId)}`,
    { headers: { Accept: "application/json" }, signal },
  );
  const body = await parsedResponse(response);
  return response.ok ? body : monidFailureResponse(response, body);
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      if (signal) signal.removeEventListener("abort", abort);
      resolve();
    };
    const timer = setTimeout(done, ms);
    if (!signal) return;
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
}

function isTerminal(run: MonidRun): boolean {
  return Boolean(run.status && TERMINAL_STATUSES.has(run.status));
}

function requiredRunId(run: MonidRun): string {
  if (run.runId) return run.runId;
  throw new AppError("UPSTREAM_UNAVAILABLE", "Monid did not return a run ID", {
    provider: "monid",
  });
}

async function waitForRun(
  monidFetch: typeof fetch,
  initial: MonidRun,
  signal?: AbortSignal | null,
): Promise<MonidRun | Response> {
  if (isTerminal(initial)) return initial;
  const runId = requiredRunId(initial);
  for (let attempt = 0; ; attempt++) {
    await sleep(
      POLL_DELAYS_MS[Math.min(attempt, POLL_DELAYS_MS.length - 1)],
      signal,
    );
    const run = await getRun(monidFetch, runId, signal);
    if (run instanceof Response || isTerminal(run)) return run;
  }
}

async function mapConcurrent<T, U>(
  values: T[],
  concurrency: number,
  fn: (value: T) => Promise<U>,
): Promise<U[]> {
  const result: U[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, async () => {
      for (;;) {
        const index = next++;
        if (index >= values.length) return;
        result[index] = await fn(values[index]);
      }
    }),
  );
  return result;
}

function parseRequestBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== "string") {
    throw new AppError(
      "INTERNAL_ERROR",
      "DataForSEO requests through Monid require a JSON string body",
    );
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new AppError("INTERNAL_ERROR", "Invalid DataForSEO JSON body");
  }
}

function monidInput(
  url: URL,
  route: MonidRoute,
  task: unknown,
  method: string,
): JsonRecord {
  const input: JsonRecord = {};
  if (method === "POST") input.body = withoutDataforseoQueueFields(task);
  if (route.pathParams) input.pathParams = route.pathParams;
  if ([...url.searchParams].length > 0) {
    input.queryParams = Object.fromEntries(url.searchParams);
  }
  return input;
}

function unsupportedAppendix(pathname: string): Response | null {
  if (pathname === "/v3/appendix/goto_url_converter") {
    return jsonWithMonidSource({
      status_code: 20000,
      status_message: "Ok.",
      tasks: [
        {
          status_code: 20000,
          status_message: "Ok.",
          path: taskPath(pathname),
          cost: 0,
          result: [],
        },
      ],
    });
  }
  if (pathname === "/v3/appendix/user_data") {
    throw new AppError(
      "AUTH_CONFIG_MISSING",
      "Monid does not expose the shared DataForSEO account snapshot",
      { provider: "monid", providerPath: pathname },
    );
  }
  return null;
}

function dataforseoUrl(input: RequestInfo | URL): URL {
  const url = new URL(rawUrl(input));
  if (url.origin === DATAFORSEO_BASE) return url;
  throw new AppError(
    "AUTH_CONFIG_MISSING",
    `Monid DataForSEO adapter refuses ${url.origin}`,
    { provider: "monid" },
  );
}

function requestMethod(init?: RequestInit): string {
  return init?.method?.toUpperCase() ?? "GET";
}

function requestBody(init?: RequestInit): BodyInit | null | undefined {
  return init?.body;
}

function requestSignal(init?: RequestInit): AbortSignal | null | undefined {
  return init?.signal;
}

function requiredRoute(pathname: string): MonidRoute {
  const route = resolveMonidRoute(pathname);
  if (route) return route;
  throw new AppError(
    "AUTH_CONFIG_MISSING",
    `Monid does not expose the DataForSEO endpoint ${pathname}`,
    { provider: "monid", providerPath: pathname },
  );
}

function requestTasks(method: string, body?: BodyInit | null): unknown[] {
  if (method !== "POST") return [{}];
  const parsed = parseRequestBody(body);
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function queuedRunResponse(
  monidFetch: typeof fetch,
  runId: string,
  pathname: string,
  signal?: AbortSignal | null,
): Promise<Response> {
  const run = await getRun(monidFetch, runId, signal);
  if (run instanceof Response) return run;
  const task = isTerminal(run)
    ? completedTask(run, pathname, {})
    : pendingTask(runId, pathname);
  return jsonWithMonidSource({
    status_code: 20000,
    status_message: "Ok.",
    tasks: [task],
  });
}

async function executeTaskRun(
  monidFetch: typeof fetch,
  endpoint: string,
  input: JsonRecord,
  queued: boolean,
  signal?: AbortSignal | null,
): Promise<MonidRun | Response> {
  const started = await startRun(monidFetch, endpoint, input, signal);
  if (started instanceof Response || queued) return started;
  return waitForRun(monidFetch, started, signal);
}

function firstResponse(runs: Array<MonidRun | Response>): Response | null {
  return runs.find((run): run is Response => run instanceof Response) ?? null;
}

function completedRuns(runs: Array<MonidRun | Response>): MonidRun[] {
  return runs.filter((run): run is MonidRun => !(run instanceof Response));
}

function firstProviderError(
  queued: boolean,
  runs: MonidRun[],
): Response | null {
  if (queued) return null;
  return (
    runs
      .map((run) => providerErrorResponse(run))
      .find((response): response is Response => response !== null) ?? null
  );
}

async function fetchDataforseoThroughMonid(
  monidFetch: typeof fetch,
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = dataforseoUrl(input);
  const pathname = url.pathname;
  const appendix = unsupportedAppendix(pathname);
  if (appendix) return appendix;

  const runId = taskGetRunId(pathname);
  const signal = requestSignal(init);
  if (runId) return queuedRunResponse(monidFetch, runId, pathname, signal);

  const method = requestMethod(init);
  const route = requiredRoute(pathname);
  const tasks = requestTasks(method, requestBody(init));
  const queued = pathname.endsWith("/task_post");
  const runs = await mapConcurrent(
    tasks,
    MONID_RUN_CONCURRENCY,
    async (task) => {
      try {
        return await executeTaskRun(
          monidFetch,
          route.endpoint,
          monidInput(url, route, task, method),
          queued,
          // A queued batch can legitimately need more than the core client's
          // 60-second live-call deadline. Its Cloudflare Workflow step supplies
          // the five-minute bound; task_get calls still use the caller's signal.
          queued ? undefined : signal,
        );
      } catch (error) {
        if (!queued) throw error;
        return { queuedStartError: error };
      }
    },
  );
  if (queued) {
    const successfulRuns: MonidRun[] = [];
    const successfulTasks: unknown[] = [];
    let firstFailure: Response | unknown;
    runs.forEach((run, index) => {
      if (run instanceof Response) {
        firstFailure ??= run;
      } else if ("queuedStartError" in run) {
        firstFailure ??= run.queuedStartError;
      } else {
        successfulRuns.push(run);
        successfulTasks.push(tasks[index]);
      }
    });
    if (successfulRuns.length > 0) {
      if (successfulRuns.length < tasks.length) {
        console.warn(
          `[openseo] Monid queued batch accepted ${successfulRuns.length}/${tasks.length} task(s)`,
        );
      }
      return dataforseoResponse(
        successfulRuns,
        successfulTasks,
        pathname,
        true,
      );
    }
    if (firstFailure instanceof Response) return firstFailure;
    throw firstFailure;
  }
  const failed = firstResponse(runs);
  if (failed) return failed;
  const successful = completedRuns(runs);
  const providerError = firstProviderError(queued, successful);
  return (
    providerError ?? dataforseoResponse(successful, tasks, pathname, queued)
  );
}

/**
 * Presents Monid's one-tool-per-run API as the DataForSEO fetch contract the
 * existing OpenSEO clients use. A paid run is never replayed here: ambiguous
 * start failures and provider 5xx responses are returned once with a source
 * marker that disables the core client's ordinary direct-provider retry.
 */
export function createMonidDataforseoFetch(
  monidFetch: typeof fetch,
): typeof fetch {
  return (input, init) => fetchDataforseoThroughMonid(monidFetch, input, init);
}
