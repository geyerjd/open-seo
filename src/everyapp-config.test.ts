import { describe, expect, it } from "vitest";

import everyAppConfig from "../everyapp.config";

describe("Every App manifest", () => {
  it("declares the optional Google Maps basemap secret", () => {
    const maps = everyAppConfig.features.maps;

    expect(maps.name).toBe("Google Maps basemap");
    expect(maps.secrets).toEqual([
      expect.objectContaining({ name: "GOOGLE_MAPS_API_KEY" }),
    ]);
    expect(maps.steps.join(" ")).toContain("Map Tiles API");
  });
});
