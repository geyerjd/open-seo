import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  businessLocations,
  citationDirectories,
  citationManualStates,
} from "@/db/schema";

async function listLocations(projectId: string) {
  return db
    .select()
    .from(businessLocations)
    .where(eq(businessLocations.projectId, projectId))
    .orderBy(asc(businessLocations.name));
}
async function getLocation(projectId: string, locationId: string) {
  return (
    (
      await db
        .select()
        .from(businessLocations)
        .where(
          and(
            eq(businessLocations.projectId, projectId),
            eq(businessLocations.id, locationId),
          ),
        )
        .limit(1)
    )[0] ?? null
  );
}
async function createLocation(row: typeof businessLocations.$inferInsert) {
  await db.insert(businessLocations).values(row);
  return row;
}
async function listDirectories(country: string) {
  return db
    .select()
    .from(citationDirectories)
    .where(eq(citationDirectories.country, country))
    .orderBy(asc(citationDirectories.name));
}
async function getDirectory(directoryId: string) {
  return (
    (
      await db
        .select()
        .from(citationDirectories)
        .where(eq(citationDirectories.id, directoryId))
        .limit(1)
    )[0] ?? null
  );
}
async function listManualStates(projectId: string, locationId: string) {
  return db
    .select()
    .from(citationManualStates)
    .where(
      and(
        eq(citationManualStates.projectId, projectId),
        eq(citationManualStates.locationId, locationId),
      ),
    );
}
async function setManualState(row: typeof citationManualStates.$inferInsert) {
  await db
    .insert(citationManualStates)
    .values(row)
    .onConflictDoUpdate({
      target: [
        citationManualStates.locationId,
        citationManualStates.directoryId,
      ],
      set: {
        listingUrl: row.listingUrl,
        status: row.status,
        updatedBy: row.updatedBy,
        updatedAt: row.updatedAt,
      },
    });
}
export const CitationRepository = {
  listLocations,
  getLocation,
  createLocation,
  listDirectories,
  getDirectory,
  listManualStates,
  setManualState,
};
