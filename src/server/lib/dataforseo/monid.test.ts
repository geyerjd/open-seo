import { afterEach, describe, expect, it, vi } from "vitest";
import { createMonidDataforseoFetch } from "./monid";
import { resolveMonidRoute, taskGetRunId } from "./monid-routing";

afterEach(() => {
  vi.useRealTimers();
});

function completeRun(overrides: Record<string, unknown> = {}) {
  return {
    runId: "run_1",
    status: "COMPLETED",
    output: [{ items: [{ keyword: "seo" }] }],
    resultCount: 1,
    cost: { value: 0.012, currency: "USD" },
    providerResponse: { httpStatus: 200 },
    ...overrides,
  };
}

function parsedCallBody(
  calls: Array<[RequestInfo | URL, RequestInit?]>,
  index = 0,
): unknown {
  const body = calls[index]?.[1]?.body;
  if (typeof body !== "string") throw new Error("Expected a string body");
  const parsed: unknown = JSON.parse(body);
  return parsed;
}

describe("DataForSEO through Monid", () => {
  it.each([
    [
      "/v3/ai_optimization/chat_gpt/llm_scraper/live/advanced",
      "/ai/chatgpt-search",
    ],
    [
      "/v3/ai_optimization/gemini/llm_scraper/live/advanced",
      "/ai/gemini-search",
    ],
    [
      "/v3/ai_optimization/perplexity/llm_responses/models",
      "/ai/perplexity-models",
    ],
    ["/v3/ai_optimization/chat_gpt/llm_responses/models", "/ai/chatgpt-models"],
    ["/v3/ai_optimization/chat_gpt/llm_responses/live", "/ai/chatgpt-response"],
    [
      "/v3/ai_optimization/perplexity/llm_responses/live",
      "/ai/perplexity-response",
    ],
    ["/v3/ai_optimization/gemini/llm_scraper/task_post", "/ai/gemini-search"],
    [
      "/v3/ai_optimization/chat_gpt/llm_scraper/task_post",
      "/ai/chatgpt-search",
    ],
    ["/v3/serp/google/ai_mode/task_post", "/serp/google-ai-mode"],
    ["/v3/serp/google/ai_mode/live/advanced", "/serp/google-ai-mode"],
    ["/v3/serp/google/organic/task_post", "/serp/google-organic"],
    ["/v3/serp/google/maps/task_post", "/serp/google-maps"],
  ])("maps %s to %s", (pathname, endpoint) => {
    expect(resolveMonidRoute(pathname)).toEqual({ endpoint });
  });

  it("maps dictionary path parameters and queued task IDs", () => {
    expect(resolveMonidRoute("/v3/serp/google/locations/us")).toEqual({
      endpoint: "/serp/google-locations",
      pathParams: { country: "us" },
    });
    expect(
      taskGetRunId("/v3/serp/google/organic/task_get/advanced/run%2F1"),
    ).toBe("run/1");
  });

  it("maps a live DataForSEO call to one Monid run and restores its envelope", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(completeRun()));
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/dataforseo_labs/google/keyword_overview/live",
      {
        method: "POST",
        body: JSON.stringify([
          { keywords: ["seo"], location_code: 2840, tag: "local-only" },
        ]),
      },
    );

    const [url] = monidFetch.mock.calls[0];
    expect(url).toBe("https://api.monid.ai/v1/run");
    expect(parsedCallBody(monidFetch.mock.calls)).toEqual({
      provider: "dataforseo",
      endpoint: "/labs/keyword-overview",
      input: {
        body: { keywords: ["seo"], location_code: 2840 },
      },
    });
    expect(response.headers.get("x-openseo-data-source")).toBe("monid");
    await expect(response.json()).resolves.toMatchObject({
      status_code: 20000,
      cost: 0.012,
      tasks: [
        {
          status_code: 20000,
          cost: 0.012,
          data: {
            keywords: ["seo"],
            location_code: 2840,
            tag: "local-only",
          },
          result: [{ items: [{ keyword: "seo" }] }],
        },
      ],
    });
  });

  it("polls an asynchronous live run to completion", async () => {
    vi.useFakeTimers();
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          { runId: "run_async", status: "RUNNING" },
          { status: 202 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({ runId: "run_async", status: "RUNNING" }),
      )
      .mockResolvedValueOnce(
        Response.json(completeRun({ runId: "run_async" })),
      );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const pending = fetchDataforseo(
      "https://api.dataforseo.com/v3/backlinks/summary/live",
      { method: "POST", body: '[{"target":"example.com"}]' },
    );
    await vi.runAllTimersAsync();
    const response = await pending;

    expect(monidFetch).toHaveBeenCalledTimes(3);
    expect(monidFetch.mock.calls[1][0]).toBe(
      "https://api.monid.ai/v1/runs/run_async",
    );
    await expect(response.json()).resolves.toMatchObject({
      tasks: [{ id: "run_async", status_code: 20000 }],
    });
  });

  it("uses the Monid run ID as the queued task ID without replaying the run", async () => {
    const requestDeadline = AbortSignal.timeout(60_000);
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          { runId: "run_queue", status: "RUNNING", cost: { value: 0.002 } },
          { status: 202 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          completeRun({
            runId: "run_queue",
            output: [{ items: [{ rank_group: 1 }] }],
          }),
        ),
      );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const posted = await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/organic/task_post",
      {
        method: "POST",
        signal: requestDeadline,
        body: JSON.stringify([
          {
            keyword: "seo",
            location_code: 2840,
            tag: "keyword_1:desktop",
            priority: 2,
            resolve_poisoned_results: true,
          },
        ]),
      },
    );
    await expect(posted.json()).resolves.toMatchObject({
      tasks: [
        {
          id: "run_queue",
          status_code: 20100,
          data: { tag: "keyword_1:desktop" },
        },
      ],
    });
    expect(monidFetch).toHaveBeenCalledTimes(1);
    expect(monidFetch.mock.calls[0]?.[1]?.signal).toBeUndefined();
    await expect(
      new Request(...monidFetch.mock.calls[0]).json(),
    ).resolves.toMatchObject({
      input: {
        body: {
          keyword: "seo",
          location_code: 2840,
        },
      },
    });
    await expect(
      new Request(...monidFetch.mock.calls[0]).json(),
    ).resolves.not.toHaveProperty("input.body.resolve_poisoned_results");

    const collected = await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/run_queue",
    );
    await expect(collected.json()).resolves.toMatchObject({
      tasks: [
        {
          id: "run_queue",
          status_code: 20000,
          result: [{ items: [{ rank_group: 1 }] }],
        },
      ],
    });
    expect(monidFetch).toHaveBeenCalledTimes(2);
  });

  it("limits concurrent Monid run starts for a queued batch", async () => {
    let active = 0;
    let maxActive = 0;
    let nextRun = 0;
    const monidFetch = vi.fn<typeof fetch>(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      nextRun += 1;
      return Response.json({
        runId: `run_${nextRun}`,
        status: "RUNNING",
      });
    });
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/organic/task_post",
      {
        method: "POST",
        body: JSON.stringify(
          Array.from({ length: 6 }, (_, index) => ({
            keyword: `keyword ${index}`,
            location_code: 2840,
          })),
        ),
      },
    );

    expect(response.ok).toBe(true);
    expect(maxActive).toBeLessThanOrEqual(2);
  });

  it("keeps successful queued tasks when another Monid start fails", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("gateway 502"))
      .mockResolvedValueOnce(
        Response.json({ runId: "run_kept", status: "RUNNING" }),
      );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/organic/task_post",
      {
        method: "POST",
        body: JSON.stringify([
          { keyword: "fails", tag: "failed:mobile" },
          { keyword: "works", tag: "kept:mobile" },
        ]),
      },
    );

    await expect(response.json()).resolves.toMatchObject({
      status_code: 20000,
      tasks: [
        {
          id: "run_kept",
          status_code: 20100,
          data: { keyword: "works", tag: "kept:mobile" },
        },
      ],
    });
  });

  it("returns a failed queued run in the existing DataForSEO task envelope", async () => {
    const monidFetch = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        runId: "run_failed",
        status: "FAILED",
        providerResponse: {
          httpStatus: 400,
          error: { status_code: 40501, message: "invalid keyword" },
        },
      }),
    );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/run_failed",
    );

    await expect(response.json()).resolves.toMatchObject({
      tasks: [
        {
          id: "run_failed",
          status_code: 40501,
          status_message: "invalid keyword",
          result: [],
        },
      ],
    });
  });

  it("passes through a failed Monid task lookup", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ message: "unauthorized" }, { status: 401 }),
      );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/organic/task_get/advanced/run_denied",
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("x-openseo-data-source")).toBe("monid");
  });

  it("passes through a failed Monid run start without replaying it", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ message: "balance empty" }, { status: 402 }),
      );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/backlinks/summary/live",
      { method: "POST", body: '[{"target":"example.com"}]' },
    );

    expect(response.status).toBe(402);
    expect(monidFetch).toHaveBeenCalledOnce();
  });

  it("returns the first provider failure from a multi-task live request", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(completeRun({ runId: "run_ok" })))
      .mockResolvedValueOnce(
        Response.json(
          completeRun({
            runId: "run_bad",
            providerResponse: {
              httpStatus: 429,
              error: { message: "rate limited" },
            },
          }),
        ),
      );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/backlinks/summary/live",
      {
        method: "POST",
        body: '[{"target":"one.example"},{"target":"two.example"}]',
      },
    );

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toMatchObject({
      message: "rate limited",
    });
  });

  it("keeps the unsupported redirect converter non-billable", async () => {
    const monidFetch = vi.fn<typeof fetch>();
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/appendix/goto_url_converter",
      { method: "POST", body: '[{"url":"https://example.com"}]' },
    );

    await expect(response.json()).resolves.toMatchObject({
      tasks: [{ status_code: 20000, cost: 0, result: [] }],
    });
    expect(monidFetch).not.toHaveBeenCalled();
  });

  it("passes path parameters to Monid dictionary runs", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(completeRun({ cost: null })));
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    await fetchDataforseo(
      "https://api.dataforseo.com/v3/serp/google/locations/us",
    );

    expect(parsedCallBody(monidFetch.mock.calls)).toEqual({
      provider: "dataforseo",
      endpoint: "/serp/google-locations",
      input: { pathParams: { country: "us" } },
    });
  });

  it("marks provider errors so the caller cannot replay a paid run", async () => {
    const monidFetch = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        completeRun({
          output: null,
          providerResponse: {
            httpStatus: 503,
            error: { message: "provider unavailable" },
          },
        }),
      ),
    );
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    const response = await fetchDataforseo(
      "https://api.dataforseo.com/v3/backlinks/summary/live",
      { method: "POST", body: '[{"target":"example.com"}]' },
    );

    expect(response.status).toBe(503);
    expect(response.headers.get("x-openseo-data-source")).toBe("monid");
    expect(monidFetch).toHaveBeenCalledTimes(1);
  });

  it("fails closed before Monid when an endpoint is not cataloged", async () => {
    const monidFetch = vi.fn<typeof fetch>();
    const fetchDataforseo = createMonidDataforseoFetch(monidFetch);

    await expect(
      fetchDataforseo("https://api.dataforseo.com/v3/not_supported/live"),
    ).rejects.toThrow("Monid does not expose the DataForSEO endpoint");
    expect(monidFetch).not.toHaveBeenCalled();
  });
});
