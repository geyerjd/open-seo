import { describe, expect, it, vi } from "vitest";
import { createMonidDataforseoFetch } from "./monid";

const locations = [
  {
    location_code: 1026201,
    location_name: "Plano,Texas,United States",
    location_type: "City",
  },
];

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

async function locationResponse(monidFetch: typeof fetch) {
  const fetchDataforseo = createMonidDataforseoFetch(monidFetch, monidFetch);
  return fetchDataforseo(
    "https://api.dataforseo.com/v3/serp/google/locations/us",
  );
}

describe("Monid output normalization", () => {
  it("unwraps dictionary responses nested under data", async () => {
    const monidFetch = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        completeRun({
          output: undefined,
          providerResponse: { httpStatus: 200, data: { data: locations } },
        }),
      ),
    );

    const response = await locationResponse(monidFetch);

    await expect(response.json()).resolves.toMatchObject({
      tasks: [{ result: locations }],
    });
  });

  it("downloads large dictionary responses before restoring the envelope", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          completeRun({
            output: {
              data: {
                download_link: "https://api.monid.ai/v1/files/run_1",
              },
            },
            providerResponse: { httpStatus: 200 },
          }),
        ),
      )
      .mockResolvedValueOnce(Response.json({ result: locations }));

    const response = await locationResponse(monidFetch);

    expect(monidFetch).toHaveBeenCalledTimes(2);
    await expect(response.json()).resolves.toMatchObject({
      tasks: [{ result: locations }],
    });
  });

  it("unwraps downloaded provider envelopes and encoded JSON", async () => {
    const monidFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          completeRun({
            output: undefined,
            providerResponse: {
              httpStatus: 200,
              data: {
                data: {
                  download_link: "https://api.monid.ai/v1/files/run_1",
                },
              },
            },
          }),
        ),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            download_link: "https://api.monid.ai/v1/files/run_1-final",
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json(
          JSON.stringify({ response: { tasks: [{ result: locations }] } }),
        ),
      );

    const response = await locationResponse(monidFetch);

    await expect(response.json()).resolves.toMatchObject({
      tasks: [{ result: locations }],
    });
  });
});
