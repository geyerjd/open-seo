import { AppError } from "@/server/lib/errors";
import { isJsonRecord, type MonidRun } from "./monid-types";

function outputDownloadLink(value: unknown): string | null {
  if (!isJsonRecord(value)) return null;
  if (typeof value.download_link === "string") return value.download_link;
  return isJsonRecord(value.data) &&
    typeof value.data.download_link === "string"
    ? value.data.download_link
    : null;
}

function downloadLink(run: MonidRun): string | null {
  const providerData = run.providerResponse?.data;
  return providerData === undefined
    ? outputDownloadLink(run.output)
    : outputDownloadLink(providerData);
}

async function downloadedJson(
  downloadFetch: typeof fetch,
  link: string,
  signal?: AbortSignal | null,
): Promise<unknown> {
  const url = new URL(link);
  if (url.protocol !== "https:") {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Monid returned an unsafe download URL",
      { provider: "monid" },
    );
  }
  const response = await downloadFetch(url, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      `Monid output download returned HTTP ${response.status}`,
      { provider: "monid", providerStatus: String(response.status) },
    );
  }
  let downloaded: unknown;
  try {
    downloaded = await response.json();
  } catch {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Monid output download returned invalid JSON",
      { provider: "monid" },
    );
  }
  if (typeof downloaded !== "string") return downloaded;
  try {
    return JSON.parse(downloaded) as unknown;
  } catch {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Monid output download returned invalid encoded JSON",
      { provider: "monid" },
    );
  }
}

export async function hydrateDownloadedOutput(
  downloadFetch: typeof fetch,
  run: MonidRun,
  signal?: AbortSignal | null,
): Promise<MonidRun> {
  let hydrated = run;
  const visited = new Set<string>();
  for (let hop = 0; hop < 4; hop++) {
    const link = downloadLink(hydrated);
    if (!link) return hydrated;
    if (visited.has(link)) {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Monid returned a cyclic output download chain",
        { provider: "monid" },
      );
    }
    visited.add(link);
    const downloaded = await downloadedJson(downloadFetch, link, signal);
    hydrated = {
      ...hydrated,
      providerResponse: { ...hydrated.providerResponse, data: downloaded },
    };
  }
  throw new AppError(
    "UPSTREAM_UNAVAILABLE",
    "Monid output download chain exceeded the supported length",
    { provider: "monid" },
  );
}
