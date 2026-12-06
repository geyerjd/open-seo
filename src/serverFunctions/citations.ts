import { createServerFn } from "@tanstack/react-start";
import { CitationTrackerService } from "@/server/features/citations/services/CitationTrackerService";
import { requireProjectContext } from "./middleware";
import {
  citationLocationSchema,
  citationProjectSchema,
  createBusinessLocationSchema,
  setCitationManualStateSchema,
} from "@/types/schemas/citations";

export const listCitationLocations = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(citationProjectSchema)
  .handler(({ context }) =>
    CitationTrackerService.listLocations(context.projectId),
  );
export const createCitationLocation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(createBusinessLocationSchema)
  .handler(({ data, context }) =>
    CitationTrackerService.createLocation(context.projectId, data),
  );
export const listCitationDirectories = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(citationLocationSchema)
  .handler(({ data, context }) =>
    CitationTrackerService.listDirectories(context.projectId, data.locationId),
  );
export const setCitationManualState = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(setCitationManualStateSchema)
  .handler(({ data, context }) =>
    CitationTrackerService.setManualState(
      context.projectId,
      context.userId,
      data,
    ),
  );
