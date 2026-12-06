import { z } from "zod";

export const citationProjectSchema = z.object({ projectId: z.string().min(1) });
export const citationLocationSchema = citationProjectSchema.extend({
  locationId: z.uuid(),
});
export const createBusinessLocationSchema = citationProjectSchema.extend({
  name: z.string().trim().min(1).max(300),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().min(1).max(150),
  region: z.string().trim().min(1).max(100),
  postcode: z.string().trim().min(1).max(30),
  phone: z.string().trim().min(1).max(40),
  website: z.url().startsWith("https://").max(2000),
  country: z.literal("US"),
  primaryCategory: z.string().trim().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export const setCitationManualStateSchema = citationLocationSchema.extend({
  directoryId: z.string().min(1).max(100),
  status: z.enum(["pending", "ignored"]),
  listingUrl: z.url().startsWith("https://").max(2000).nullable(),
});
