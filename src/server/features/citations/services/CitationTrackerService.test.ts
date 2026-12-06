import { beforeEach, describe, expect, it, vi } from "vitest";
import { CitationTrackerService } from "./CitationTrackerService";
import { CitationRepository } from "../repositories/CitationRepository";

vi.mock("../repositories/CitationRepository", () => ({
  CitationRepository: {
    getLocation: vi.fn(),
    getDirectory: vi.fn(),
    listDirectories: vi.fn(),
    listManualStates: vi.fn(),
    listLocations: vi.fn(),
    createLocation: vi.fn(),
    setManualState: vi.fn(),
  },
}));

const location = {
  id: "location-1",
  projectId: "project-1",
  country: "US",
  name: "Acme",
  address: "10 Main St",
  city: "New York",
  region: "NY",
  postcode: "10001",
  phone: "2125550101",
  website: "https://acme.example",
  primaryCategory: "Bakery",
  latitude: 40.7,
  longitude: -73.9,
  createdAt: "2026-12-06",
  updatedAt: "2026-12-06",
};
const directory = {
  id: "yelp",
  registryVersion: "us-v1",
  country: "US",
  category: "all",
  domain: "yelp.com",
  name: "Yelp",
  directoryType: "directory",
  claimUrl: "https://biz.yelp.com/",
  costType: "free",
  queryTemplate: "site:yelp.com/biz {name}",
  extractionVersion: "v1",
};

beforeEach(() => {
  vi.mocked(CitationRepository.getLocation).mockResolvedValue(location);
  vi.mocked(CitationRepository.getDirectory).mockResolvedValue(directory);
  vi.mocked(CitationRepository.listDirectories).mockResolvedValue([directory]);
  vi.mocked(CitationRepository.listManualStates).mockResolvedValue([]);
  vi.mocked(CitationRepository.setManualState).mockResolvedValue(undefined);
});

describe("citation tracker project boundary", () => {
  it("scopes directory reads to the current project and location", async () => {
    await CitationTrackerService.listDirectories("project-2", "location-1");
    expect(CitationRepository.getLocation).toHaveBeenCalledWith(
      "project-2",
      "location-1",
    );
    expect(CitationRepository.listManualStates).toHaveBeenCalledWith(
      "project-2",
      "location-1",
    );
  });

  it("keeps supplied URLs pending and scoped to the authenticated project", async () => {
    await CitationTrackerService.setManualState("project-1", "user-1", {
      projectId: "untrusted-project",
      locationId: "location-1",
      directoryId: "yelp",
      status: "pending",
      listingUrl: "https://www.yelp.com/biz/example",
    });
    expect(CitationRepository.setManualState).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "project-1",
        locationId: "location-1",
        directoryId: "yelp",
        status: "pending",
      }),
    );
  });

  it("rejects URLs on a different host", async () => {
    await expect(
      CitationTrackerService.setManualState("project-1", "user-1", {
        projectId: "project-1",
        locationId: "location-1",
        directoryId: "yelp",
        status: "pending",
        listingUrl: "https://yelp.com.evil.example/listing",
      }),
    ).rejects.toThrow("this directory's website");
    expect(CitationRepository.setManualState).not.toHaveBeenCalled();
  });
});
