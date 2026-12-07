import { describe, expect, it } from "vitest";
import {
  createLocalTrackerSchema,
  updateLocalKeywordsSchema,
} from "./local-seo";

const keywords = Array.from({ length: 50 }, (_, index) => `keyword ${index}`);

describe("local SEO keyword schemas", () => {
  it("accepts more than the former 20-keyword limit when updating a tracker", () => {
    expect(
      updateLocalKeywordsSchema.safeParse({
        projectId: "project-1",
        trackerId: "00000000-0000-4000-8000-000000000000",
        keywords,
      }).success,
    ).toBe(true);
  });

  it("accepts more than the former 20-keyword limit when creating a tracker", () => {
    expect(
      createLocalTrackerSchema.safeParse({
        projectId: "project-1",
        business: {
          title: "Example Business",
          cid: "123",
          placeId: null,
          address: "1 Main St",
          latitude: 33,
          longitude: -96,
        },
        keywords,
        gridSize: 3,
        spacingKm: 1,
      }).success,
    ).toBe(true);
  });
});
