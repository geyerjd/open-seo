import { jsonWithMonidSource } from "./monid-response";
import { isJsonRecord, type JsonRecord, type MonidRun } from "./monid-types";

function runOutput(run: MonidRun): unknown {
  return (
    run.providerResponse?.data ?? run.providerResponse?.error ?? run.output
  );
}

function successfulResult(run: MonidRun): unknown[] {
  return findResultArray(runOutput(run), 0) ?? [];
}

const WRAPPER_KEYS = [
  "data",
  "output",
  "response",
  "providerResponse",
  "body",
] as const;

function findResultArray(value: unknown, depth: number): unknown[] | null {
  if (depth > 8) return null;
  if (Array.isArray(value)) return value as unknown[];
  if (!isJsonRecord(value)) return null;

  if (Array.isArray(value.result)) return value.result as unknown[];
  if (Array.isArray(value.tasks)) {
    for (const task of value.tasks) {
      const result = findResultArray(task, depth + 1);
      if (result) return result;
    }
  }
  for (const key of WRAPPER_KEYS) {
    const result = findResultArray(value[key], depth + 1);
    if (result) return result;
  }
  return null;
}

function runCostUsd(run: MonidRun): number {
  return typeof run.cost?.value === "number" ? run.cost.value : 0;
}

export function taskPath(pathname: string): string[] {
  return pathname.replace(/^\//, "").split("/");
}

function runErrorMessage(run: MonidRun): string {
  const output = runOutput(run);
  if (isJsonRecord(output) && typeof output.message === "string") {
    return output.message;
  }
  if (typeof output === "string") return output;
  return `Monid run ${run.status ?? "failed"}`;
}

function failedTaskStatus(run: MonidRun): number {
  const output = runOutput(run);
  if (isJsonRecord(output) && typeof output.status_code === "number") {
    return output.status_code;
  }
  const providerStatus = run.providerResponse?.httpStatus;
  return providerStatus && providerStatus >= 400 ? providerStatus : 50000;
}

function failedTask(
  run: MonidRun,
  pathname: string,
  originalInput: unknown,
): JsonRecord {
  return {
    id: run.runId,
    status_code: failedTaskStatus(run),
    status_message: runErrorMessage(run),
    path: taskPath(pathname),
    cost: runCostUsd(run),
    data: originalInput,
    result: [],
  };
}

function successfulTask(
  run: MonidRun,
  pathname: string,
  originalInput: unknown,
): JsonRecord {
  const result = successfulResult(run);
  return {
    id: run.runId,
    status_code: 20000,
    status_message: "Ok.",
    path: taskPath(pathname),
    cost: runCostUsd(run),
    result_count: run.resultCount ?? result.length,
    data: originalInput,
    result,
  };
}

export function completedTask(
  run: MonidRun,
  pathname: string,
  originalInput: unknown,
): JsonRecord {
  const providerStatus = run.providerResponse?.httpStatus ?? 200;
  return run.status === "COMPLETED" && providerStatus < 400
    ? successfulTask(run, pathname, originalInput)
    : failedTask(run, pathname, originalInput);
}

export function providerErrorResponse(run: MonidRun): Response | null {
  const providerStatus = run.providerResponse?.httpStatus;
  if (run.status === "COMPLETED") {
    return providerStatus && providerStatus >= 400
      ? jsonWithMonidSource(runOutput(run), { status: providerStatus })
      : null;
  }
  if (!run.status) return null;
  return jsonWithMonidSource(
    { message: runErrorMessage(run), runId: run.runId, status: run.status },
    { status: 502 },
  );
}

export function pendingTask(runId: string, pathname: string): JsonRecord {
  return {
    id: runId,
    status_code: 40602,
    status_message: "Task In Queue.",
    path: taskPath(pathname),
    cost: 0,
    result: [],
  };
}

function queuedTask(
  run: MonidRun,
  pathname: string,
  originalInput: unknown,
): JsonRecord {
  return {
    id: run.runId,
    status_code: 20100,
    status_message: "Task Created.",
    path: taskPath(pathname),
    cost: runCostUsd(run),
    data: originalInput,
    result: [],
  };
}

export function dataforseoResponse(
  runs: MonidRun[],
  tasks: unknown[],
  pathname: string,
  queued: boolean,
): Response {
  const results = runs.map((run, index) =>
    queued
      ? queuedTask(run, pathname, tasks[index])
      : completedTask(run, pathname, tasks[index]),
  );
  return jsonWithMonidSource({
    status_code: 20000,
    status_message: "Ok.",
    cost: results.reduce(
      (sum, task) => sum + (typeof task.cost === "number" ? task.cost : 0),
      0,
    ),
    tasks: results,
  });
}
