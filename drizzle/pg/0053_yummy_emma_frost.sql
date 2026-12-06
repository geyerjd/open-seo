CREATE TABLE "business_location_variants" (
	"id" text PRIMARY KEY NOT NULL,
	"location_id" text NOT NULL,
	"field" text NOT NULL,
	"value" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_locations" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"city" text NOT NULL,
	"region" text NOT NULL,
	"postcode" text NOT NULL,
	"phone" text NOT NULL,
	"website" text NOT NULL,
	"country" text NOT NULL,
	"primary_category" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "citation_directories" (
	"id" text PRIMARY KEY NOT NULL,
	"registry_version" text NOT NULL,
	"name" text NOT NULL,
	"domain" text NOT NULL,
	"country" text NOT NULL,
	"category" text NOT NULL,
	"directory_type" text NOT NULL,
	"claim_url" text NOT NULL,
	"cost_type" text NOT NULL,
	"query_template" text NOT NULL,
	"extraction_version" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "citation_manual_states" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"location_id" text NOT NULL,
	"directory_id" text NOT NULL,
	"listing_url" text,
	"status" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_location_variants" ADD CONSTRAINT "business_location_variants_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_locations" ADD CONSTRAINT "business_locations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citation_manual_states" ADD CONSTRAINT "citation_manual_states_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citation_manual_states" ADD CONSTRAINT "citation_manual_states_location_id_business_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."business_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citation_manual_states" ADD CONSTRAINT "citation_manual_states_directory_id_citation_directories_id_fk" FOREIGN KEY ("directory_id") REFERENCES "public"."citation_directories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "business_location_variants_value_idx" ON "business_location_variants" USING btree ("location_id","field","value");--> statement-breakpoint
CREATE INDEX "business_locations_project_idx" ON "business_locations" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "citation_manual_states_location_directory_idx" ON "citation_manual_states" USING btree ("location_id","directory_id");--> statement-breakpoint
CREATE INDEX "citation_manual_states_project_idx" ON "citation_manual_states" USING btree ("project_id");
--> statement-breakpoint
INSERT INTO citation_directories (id, registry_version, name, domain, country, category, directory_type, claim_url, cost_type, query_template, extraction_version) VALUES ('google-business-profile','us-v1','Google Business Profile','google.com','US','all','search','https://www.google.com/business/','free','site:google.com/maps {name} {city} {region}','v1');
--> statement-breakpoint
INSERT INTO citation_directories (id, registry_version, name, domain, country, category, directory_type, claim_url, cost_type, query_template, extraction_version) VALUES ('apple-maps','us-v1','Apple Maps','apple.com','US','all','maps','https://businessconnect.apple.com/','free','site:maps.apple.com {name} {city} {region}','v1');
--> statement-breakpoint
INSERT INTO citation_directories (id, registry_version, name, domain, country, category, directory_type, claim_url, cost_type, query_template, extraction_version) VALUES ('bing-places','us-v1','Bing Places','bing.com','US','all','maps','https://www.bingplaces.com/','free','site:bing.com/maps {name} {city} {region}','v1');
--> statement-breakpoint
INSERT INTO citation_directories (id, registry_version, name, domain, country, category, directory_type, claim_url, cost_type, query_template, extraction_version) VALUES ('yelp','us-v1','Yelp','yelp.com','US','all','directory','https://biz.yelp.com/','free','site:yelp.com/biz {name} {city} {region}','v1');
--> statement-breakpoint
INSERT INTO citation_directories (id, registry_version, name, domain, country, category, directory_type, claim_url, cost_type, query_template, extraction_version) VALUES ('facebook-pages','us-v1','Facebook Pages','facebook.com','US','all','social','https://www.facebook.com/pages/create','free','site:facebook.com {name} {city} {region}','v1');