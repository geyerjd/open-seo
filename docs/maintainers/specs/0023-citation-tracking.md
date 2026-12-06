# Citation tracking

Citation tracking measures whether a location appears on important third-party business directories, whether each live listing matches the project's canonical name, address, postcode, and phone number, and which directories list competitors but not the project.

This feature is location-scoped. It complements Google Business Profile research and local rank tracking. It does not replace either workflow.

## User experience

Each project can add one or more business locations. A location stores its canonical business name, address, postcode, phone number, website, country, primary category, and geographic coordinates. The citation page requires those fields before it can run a check.

The citation page has four addressable views:

- Overview shows coverage, accuracy, changes since the previous completed check, and the latest check's evidence time.
- Directories lists every tracked directory with Live, Missing, Pending, Unverified, or Ignored status.
- Competitor gaps lists directories that contain one or more configured competitors but no verified project listing.
- History shows completed checks and changes to listing status or normalized business details.

The overview reports separate metrics:

- coverage: live tracked directories divided by eligible tracked directories
- accuracy: live listings whose required canonical fields all match divided by live listings with readable evidence
- unresolved: listings that could not be read or matched with enough confidence
- opportunity: missing eligible directories plus verified competitor gaps

OpenSEO must not combine these metrics into an opaque score. If a later version adds a score, its formula and inputs must be visible.

Directory rows show the directory, listing URL, observed business details, field-level match state, authority or quality evidence when a provider supplies it, cost type when known, last observed time, and available actions. Actions include opening the listing, opening the directory's create or claim page, marking a listing Pending or Ignored, supplying a listing URL, and requesting a recheck.

Users can filter and sort by directory, status, field mismatch, directory type, authority, cost type, and whether a competitor is present. CSV export contains the normalized row data and evidence timestamps. A report widget can summarize coverage, accuracy, unresolved listings, and the highest-value gaps.

## Checks and evidence

A completed check is an immutable observation set. Its run time and each source's observation time remain separate. Reprocessing stored evidence must not appear as a fresh check.

The discovery pipeline is provider-neutral:

1. Select eligible directories from a versioned country and category registry.
2. Search for candidate listing URLs using the project's configured search provider and directory-specific query templates.
3. Fetch candidate pages through the existing crawl gateway and record response, redirect, and extraction evidence.
4. Extract business details from structured data first, then stable directory-specific selectors, then bounded text evidence.
5. Normalize each field and compare it with the canonical location.
6. Store all candidate outcomes, including missing, blocked, ambiguous, and unreadable results.
7. Search the same directory set for configured local competitors and retain only evidence-backed gaps.

Manual listing URLs enter the same evidence pipeline. A user-supplied URL is not Live until a check retrieves evidence that identifies the location. A directory homepage can be Pending, but it cannot be Live evidence.

The directory registry is OpenSEO-owned data. It contains stable directory identity, country eligibility, category eligibility, directory type, create or claim URL, cost type when known, query templates, and extraction strategy version. OpenSEO must not import another product's proprietary directory list, authority score, or scoring formula.

Initial coverage should favor a small maintained registry of high-value United States directories. A provider or community contribution can extend the registry after the extraction contract and evidence requirements are proven.

## NAP matching

Name, address, postcode, and phone comparisons produce Match, Mismatch, Missing, or Unverified independently.

Normalization is deterministic and preserves raw values:

- names use Unicode normalization, case folding, punctuation folding, and configurable legal-suffix handling
- phones compare E.164 values after country-aware parsing
- postcodes use country-specific canonical formats
- addresses use structured components when available and conservative abbreviation normalization

An address parser may identify equivalent formatting, but it must not silently treat different suite numbers, street numbers, cities, regions, or countries as equal. Low-confidence equivalence remains Unverified.

The location owns one canonical value per field and can also own explicit accepted variants. Accepted variants are relational records with an audit trail, not JSON embedded in the location row.

## Persistence

Persistence remains normalized and compatible with SQLite and Postgres.

- `business_locations` belongs to a project and stores canonical location fields.
- `business_location_variants` stores accepted field variants.
- `citation_directories` stores the versioned directory registry.
- `citation_trackers` stores location-level schedule and inclusion settings.
- `citation_tracker_directories` stores per-tracker directory overrides.
- `citation_checks` stores run state, trigger, start time, completion time, and registry version.
- `citation_observations` stores one directory outcome per check.
- `citation_candidates` stores every candidate URL and its discovery evidence.
- `citation_field_observations` stores raw value, normalized value, match state, confidence, and evidence reference for each field.
- `citation_competitor_observations` stores evidence-backed competitor presence by directory and check.
- `citation_manual_states` stores Pending and Ignored decisions without rewriting historical observations.

Repositories import the provider-aware database from the canonical schema barrel. New tables have matching SQLite and Postgres definitions, foreign keys, uniqueness rules, and indexes. A project or organization boundary is present in every query path.

## Application boundaries

The server flow follows the existing TanStack server function to service to repository pattern.

`CitationTrackerService` owns setup, reads, filters, exports, and recheck requests. `CitationCheckService` owns idempotent run creation and completion. Provider adapters own discovery, crawl, extraction, and optional authority evidence. Repositories own persistence only.

Scheduled checks use the existing workflow runtime. Manual and scheduled triggers share the same claim so concurrent requests cannot create duplicate paid work. A failed run preserves the latest completed check and records its last completed stage.

Provider cost estimates appear before a manual run. Paid calls reserve and settle usage through the existing billing seams. A retry must not repeat a possibly charged provider mutation without a provider receipt proving it is safe.

## MCP and agent workflow

The first release exposes read tools after the UI and persistence contract is stable:

- `get_citation_summary`
- `list_citation_directories`
- `list_citation_gaps`
- `get_citation_history`

Mutation tools for setup, manual URLs, accepted variants, and rechecks can follow with explicit cost and confirmation fields. A shipped `citation-audit` skill can combine the read tools into an evidence-backed repair plan. Adding a tool or shipped skill requires the plugin version and synchronized plugin copies required by the repository policy.

## Out of scope

This specification does not add a managed citation-submission marketplace. Human submission, directory-account custody, aggregator subscriptions, duplicate-removal fulfillment, payment, and delivery guarantees are separate commercial capabilities. Citation tracking can identify and prioritize those needs without claiming that OpenSEO completed them.

## Delivery slices

1. Add location persistence, the directory registry, manual URLs, deterministic NAP matching, and a read-only directory table.
2. Add automated discovery and crawl evidence for a bounded United States registry, then coverage and accuracy summaries.
3. Add history, change deltas, reruns, exports, and report widgets.
4. Add competitor gaps, MCP read tools, and the agent skill.
5. Add scheduled checks and notifications after run cost and provider reliability are measured.

Each slice must ship a vertical path with dual-dialect persistence, tenant isolation, billing evidence where applicable, and browser acceptance. A provider response or queued workflow receipt alone is not a completed check.

## Alternatives

Using only DataForSEO Business Listings would reuse an existing integration, but that endpoint searches Google business records rather than verifying the same location across independent directories. It can assist entity resolution, not replace citation evidence.

Using search-result presence as the final status would be cheaper, but a result snippet cannot prove that the listing page is live or that its business details match. Search identifies candidates. Page evidence determines status.

Saving one current row per directory would simplify reads, but it would erase change history and make stale evidence look current. Immutable checks preserve source time, deltas, and auditability.

Copying a competitor's directory inventory and composite score would speed initial parity, but it would create an opaque and potentially proprietary dependency. OpenSEO uses an original, versioned registry and separate transparent metrics.
