import { AppError } from "@/server/lib/errors";
import type { z } from "zod";
import type {
  createBusinessLocationSchema,
  setCitationManualStateSchema,
} from "@/types/schemas/citations";
import { CitationRepository as repo } from "../repositories/CitationRepository";

async function createLocation(
  projectId: string,
  input: z.infer<typeof createBusinessLocationSchema>,
) {
  const now = new Date().toISOString();
  return repo.createLocation({
    ...input,
    id: crypto.randomUUID(),
    projectId,
    createdAt: now,
    updatedAt: now,
  });
}
async function listLocations(projectId: string) {
  return repo.listLocations(projectId);
}
async function listDirectories(projectId: string, locationId: string) {
  const location = await repo.getLocation(projectId, locationId);
  if (!location)
    throw new AppError(
      "VALIDATION_ERROR",
      "Business location not found in this project.",
    );
  const [directories, states] = await Promise.all([
    repo.listDirectories(location.country),
    repo.listManualStates(projectId, locationId),
  ]);
  const byDirectory = new Map(
    states.map((state) => [state.directoryId, state]),
  );
  return directories.map((directory) => {
    const manual = byDirectory.get(directory.id);
    return {
      ...directory,
      listingUrl: manual?.listingUrl ?? null,
      status: manual?.status ?? "unverified",
    };
  });
}
async function setManualState(
  projectId: string,
  userId: string,
  input: z.infer<typeof setCitationManualStateSchema>,
) {
  const location = await repo.getLocation(projectId, input.locationId);
  if (!location)
    throw new AppError(
      "VALIDATION_ERROR",
      "Business location not found in this project.",
    );
  const directory = await repo.getDirectory(input.directoryId);
  if (!directory || directory.country !== location.country)
    throw new AppError(
      "VALIDATION_ERROR",
      "Directory is not eligible for this location.",
    );
  if (input.listingUrl) {
    const url = new URL(input.listingUrl);
    if (
      url.username ||
      url.password ||
      url.port ||
      (url.hostname !== directory.domain &&
        !url.hostname.endsWith(`.${directory.domain}`))
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Listing URL must be on this directory's website.",
      );
    }
  }
  await repo.setManualState({
    id: crypto.randomUUID(),
    projectId,
    locationId: input.locationId,
    directoryId: input.directoryId,
    listingUrl: input.listingUrl,
    status: input.status,
    updatedBy: userId,
    updatedAt: new Date().toISOString(),
  });
  return { saved: true };
}
export const CitationTrackerService = {
  createLocation,
  listLocations,
  listDirectories,
  setManualState,
};
