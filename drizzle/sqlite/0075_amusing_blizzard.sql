CREATE TABLE `business_location_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`location_id` text NOT NULL,
	`field` text NOT NULL,
	`value` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`location_id`) REFERENCES `business_locations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `business_location_variants_value_idx` ON `business_location_variants` (`location_id`,`field`,`value`);--> statement-breakpoint
CREATE TABLE `business_locations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`address` text NOT NULL,
	`city` text NOT NULL,
	`region` text NOT NULL,
	`postcode` text NOT NULL,
	`phone` text NOT NULL,
	`website` text NOT NULL,
	`country` text NOT NULL,
	`primary_category` text NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `business_locations_project_idx` ON `business_locations` (`project_id`);--> statement-breakpoint
CREATE TABLE `citation_directories` (
	`id` text PRIMARY KEY NOT NULL,
	`registry_version` text NOT NULL,
	`name` text NOT NULL,
	`domain` text NOT NULL,
	`country` text NOT NULL,
	`category` text NOT NULL,
	`directory_type` text NOT NULL,
	`claim_url` text NOT NULL,
	`cost_type` text NOT NULL,
	`query_template` text NOT NULL,
	`extraction_version` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `citation_manual_states` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`location_id` text NOT NULL,
	`directory_id` text NOT NULL,
	`listing_url` text,
	`status` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`location_id`) REFERENCES `business_locations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`directory_id`) REFERENCES `citation_directories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `citation_manual_states_location_directory_idx` ON `citation_manual_states` (`location_id`,`directory_id`);--> statement-breakpoint
CREATE INDEX `citation_manual_states_project_idx` ON `citation_manual_states` (`project_id`);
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