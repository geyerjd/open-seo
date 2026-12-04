# Google Maps EveryApp Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the optional Google Maps basemap secret installable and deployable for OpenSEO on Every App.

**Architecture:** Declare the existing server-side `GOOGLE_MAPS_API_KEY` dependency in the Every App manifest as an optional feature. Keep all browser traffic routed through OpenSEO's existing copyright and tile endpoints, and add a manifest regression test so future deploys cannot omit the binding.

**Tech Stack:** TypeScript, Every App manifest, Vitest, Cloudflare Workers.

---

### Task 1: Guard the manifest contract

**Files:**

- Create: `src/everyapp-config.test.ts`
- Modify: `everyapp.config.ts`

- [ ] **Step 1: Write the failing test**

Import the manifest and assert that an optional Google Maps feature declares exactly one `GOOGLE_MAPS_API_KEY` secret and documents Map Tiles API setup.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test src/everyapp-config.test.ts`

Expected: FAIL because `features.maps` does not exist.

- [ ] **Step 3: Write minimal implementation**

Add `features.maps` with a user-facing name, reason, setup steps, and a `GOOGLE_MAPS_API_KEY` secret declaration. Update the manifest header comment to include the optional map secret.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test src/everyapp-config.test.ts`

Expected: PASS.

### Task 2: Validate and deploy

**Files:**

- Verify: `everyapp.config.ts`
- Verify: `src/server/features/local-seo/services/GoogleMapsService.ts`

- [ ] **Step 1: Run repository validation**

Run: `pnpm test src/everyapp-config.test.ts && pnpm lint && pnpm build`

Expected: all commands exit 0.

- [ ] **Step 2: Commit and publish the patch branch**

Commit the manifest and regression test, then push `fix/google-maps-config` to the authorized fork.

- [ ] **Step 3: Configure the restricted runtime secret**

Create or reuse a Google Cloud key restricted to Map Tiles API, then store it as the masked `GOOGLE_MAPS_API_KEY` secret for the `openseo` app.

- [ ] **Step 4: Deploy through Every App**

Install the patched GitHub ref through the authenticated Village IMG gateway.

- [ ] **Step 5: Verify production behavior**

Confirm the deployed manifest exposes the Maps feature, the secret is bound, the copyright endpoint succeeds, a tile endpoint returns an image, and the live Local SEO screen renders Google tiles without the unavailable warning.
