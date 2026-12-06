import {
  index,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";

export const businessLocations = sqliteTable(
  "business_locations",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address").notNull(),
    city: text("city").notNull(),
    region: text("region").notNull(),
    postcode: text("postcode").notNull(),
    phone: text("phone").notNull(),
    website: text("website").notNull(),
    country: text("country").notNull(),
    primaryCategory: text("primary_category").notNull(),
    latitude: real("latitude").notNull(),
    longitude: real("longitude").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("business_locations_project_idx").on(t.projectId)],
);

export const businessLocationVariants = sqliteTable(
  "business_location_variants",
  {
    id: text("id").primaryKey(),
    locationId: text("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    field: text("field", {
      enum: ["name", "address", "postcode", "phone"],
    }).notNull(),
    value: text("value").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("business_location_variants_value_idx").on(
      t.locationId,
      t.field,
      t.value,
    ),
  ],
);

export const citationDirectories = sqliteTable("citation_directories", {
  id: text("id").primaryKey(),
  registryVersion: text("registry_version").notNull(),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  country: text("country").notNull(),
  category: text("category").notNull(),
  directoryType: text("directory_type").notNull(),
  claimUrl: text("claim_url").notNull(),
  costType: text("cost_type").notNull(),
  queryTemplate: text("query_template").notNull(),
  extractionVersion: text("extraction_version").notNull(),
});

export const citationManualStates = sqliteTable(
  "citation_manual_states",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    locationId: text("location_id")
      .notNull()
      .references(() => businessLocations.id, { onDelete: "cascade" }),
    directoryId: text("directory_id")
      .notNull()
      .references(() => citationDirectories.id, { onDelete: "no action" }),
    listingUrl: text("listing_url"),
    status: text("status", { enum: ["pending", "ignored"] }).notNull(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("citation_manual_states_location_directory_idx").on(
      t.locationId,
      t.directoryId,
    ),
    index("citation_manual_states_project_idx").on(t.projectId),
  ],
);
