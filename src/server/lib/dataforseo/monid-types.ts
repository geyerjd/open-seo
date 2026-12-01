export type JsonRecord = Record<string, unknown>;

export type MonidRun = JsonRecord & {
  runId?: string;
  status?: string;
  output?: unknown;
  resultCount?: number | null;
  cost?: { value?: number; currency?: string } | null;
  providerResponse?: {
    httpStatus?: number;
    data?: unknown;
    error?: unknown;
  };
};

export function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
