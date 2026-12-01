const MONID_SOURCE_HEADER = "x-openseo-data-source";

function responseWithMonidSource(
  body: BodyInit | null,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  headers.set(MONID_SOURCE_HEADER, "monid");
  return new Response(body, { ...init, headers });
}

export function jsonWithMonidSource(
  value: unknown,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  return responseWithMonidSource(JSON.stringify(value), { ...init, headers });
}

/** Monid-backed responses must not trigger a second paid run on provider 5xx. */
export function isMonidDataforseoResponse(response: Response): boolean {
  return response.headers.get(MONID_SOURCE_HEADER) === "monid";
}
