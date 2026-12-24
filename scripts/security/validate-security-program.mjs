#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import YAML from "yaml";

const root = process.cwd();
/** @type {string[]} */
const errors = [];
const headings = [
  "## System",
  "## Principals",
  "## Assets",
  "## Wanted",
  "## Not wanted",
  "## Validation",
  "## Surfaces",
  "## Global invariants",
];
const TRIVY_IMAGE =
  "aquasec/trivy@sha256:be1190afcb28352bfddc4ddeb71470835d16462af68d310f9f4bca710961a41e";
const EXPECTED_TRIVY_EXCEPTIONS = new Map([
  ["CVE-2023-45853", ["pkg:deb/debian/zlib1g@1.2.13.dfsg-1%2Bdeb12u1?epoch=1"]],
  [
    "CVE-2025-69720",
    [
      "pkg:deb/debian/libtinfo6@6.4-4",
      "pkg:deb/debian/ncurses-base@6.4-4",
      "pkg:deb/debian/ncurses-bin@6.4-4",
    ],
  ],
  [
    "CVE-2026-146838",
    [
      "pkg:deb/debian/libc-bin@2.36-9%2Bdeb12u15",
      "pkg:deb/debian/libc6@2.36-9%2Bdeb12u15",
    ],
  ],
  [
    "CVE-2026-16742",
    [
      "pkg:deb/debian/libsystemd0@252.39-1~deb12u2",
      "pkg:deb/debian/libudev1@252.39-1~deb12u2",
    ],
  ],
  ["CVE-2026-41992", ["pkg:deb/debian/gzip@1.12-1"]],
  ["CVE-2026-54369", ["pkg:deb/debian/libacl1@2.3.1-3"]],
  ["CVE-2026-91094", ["pkg:deb/debian/dpkg@1.21.23"]],
  ["CVE-2026-9538", ["pkg:deb/debian/perl-base@5.36.0-7%2Bdeb12u4"]],
]);
const TRIVY_REPORT_RUN = `set -euo pipefail
mkdir -p "$RUNNER_TEMP/trivy-cache"
docker run --rm \\
  -v /var/run/docker.sock:/var/run/docker.sock \\
  -v "$RUNNER_TEMP/trivy-cache:/root/.cache/trivy" \\
  -v "$RUNNER_TEMP:/output" \\
  ${TRIVY_IMAGE} \\
  image --scanners vuln --severity HIGH,CRITICAL --exit-code 0 --format json \\
  --output "/output/trivy-\${{ matrix.name }}.json" \\
  "local/security-\${{ matrix.name }}:scan"
node scripts/security/validate-trivy-report.mjs \\
  "$RUNNER_TEMP/trivy-\${{ matrix.name }}.json" .trivyignore.yaml`;
const TRIVY_BLOCK_RUN = `set -euo pipefail
mkdir -p "$RUNNER_TEMP/trivy-cache"
docker run --rm \\
  -v /var/run/docker.sock:/var/run/docker.sock \\
  -v "$RUNNER_TEMP/trivy-cache:/root/.cache/trivy" \\
  -v "$PWD:/work:ro" \\
  ${TRIVY_IMAGE} \\
  image --scanners vuln --severity HIGH,CRITICAL \\
  --ignorefile /work/.trivyignore.yaml --exit-code 1 \\
  "local/security-\${{ matrix.name }}:scan"`;
const SELF_HOST_RUNTIME_RUN = `docker run --rm --entrypoint sh local/security-self-host:scan -lc '
  set -eu
  test ! -e /usr/local/bin/pnpm
  test ! -e /usr/local/bin/npm
  test ! -d /usr/local/lib/node_modules/corepack
  test ! -d /root/.cache/node/corepack
  test -x ./node_modules/.bin/tsx
  test -x ./node_modules/.bin/wrangler
  test -x ./node_modules/.bin/vite
  test -x ./node_modules/.bin/tsc
  test "$NODE_OPTIONS" = "--max-old-space-size=4096"
  sh -n deploy/docker/docker-entrypoint.sh
'`;
const STANDALONE_RUNTIME_RUN = `docker run --rm --entrypoint sh local/security-standalone:scan -lc '
  set -eu
  test ! -e /usr/local/bin/npm
  test -x /usr/local/bin/celld
  test -r /etc/ssl/certs/ca-certificates.crt
  test -r /opt/standalone/run.sh
  test -r /opt/standalone/init.sh
  test -r /opt/standalone/storage-http.mjs
  test -r /opt/openseo/public/everyapp-icon.svg
  test "$(celld --version)" = "celld 0.5.1"
  node -e "fetch(\\"https://example.com\\").then(function(r){process.exit(r.ok?0:1)}).catch(function(){process.exit(1)})"
'`;
/** @param {string} message */
const fail = (message) => errors.push(message);
/** @param {string} ref */
const isPinned = (ref) =>
  ref.startsWith("./") ||
  ref.startsWith("docker://") ||
  /@[0-9a-f]{40}(?:\s|$)/.test(ref);

/** @param {string} text */
function containerPolicyErrors(text) {
  /** @type {string[]} */
  const policyErrors = [];
  let workflow;
  try {
    workflow = YAML.parse(text);
  } catch (error) {
    return [
      "security.yml is not valid YAML: " +
        (error instanceof Error ? error.message : String(error)),
    ];
  }
  const job = workflow?.jobs?.["container-scan"];
  if (!job || typeof job !== "object") return ["container scan job is missing"];
  const hasOwn = (value, key) =>
    value != null && Object.prototype.hasOwnProperty.call(value, key);
  if (hasOwn(workflow?.defaults?.run, "shell")) {
    policyErrors.push(
      "workflow shell overrides are prohibited for container gates",
    );
  }
  if (hasOwn(job, "continue-on-error") || hasOwn(job, "if")) {
    policyErrors.push("container scan job must run and propagate failures");
  }
  if (hasOwn(job?.defaults?.run, "shell")) {
    policyErrors.push("container scan job shell overrides are prohibited");
  }
  const steps = job.steps;
  if (!Array.isArray(steps)) return ["container scan steps are missing"];
  const named = (name) => steps.find((step) => step?.name === name);
  const requireUnconditional = (step, label) => {
    if (!step || typeof step.run !== "string") {
      policyErrors.push(`${label} must be an explicit command`);
      return false;
    }
    if (
      hasOwn(step, "if") ||
      hasOwn(step, "continue-on-error") ||
      hasOwn(step, "shell")
    ) {
      policyErrors.push(`${label} must always run and propagate failures`);
    }
    return true;
  };

  const report = named("Report all high and critical findings");
  if (
    requireUnconditional(report, "container report scan") &&
    report.run.trim() !== TRIVY_REPORT_RUN
  ) {
    policyErrors.push(
      "container report scan must match the fail-closed contract",
    );
  }
  const blocker = named("Block non-exempt high and critical findings");
  if (
    requireUnconditional(blocker, "container blocking scan") &&
    blocker.run.trim() !== TRIVY_BLOCK_RUN
  ) {
    policyErrors.push(
      "container blocking scan must match the fail-closed contract",
    );
  }

  const runtime = named("Verify self-host runtime surface");
  if (
    runtime?.if !== "${{ matrix.name == 'self-host' }}" ||
    hasOwn(runtime, "continue-on-error") ||
    hasOwn(runtime, "shell") ||
    runtime?.run?.trim() !== SELF_HOST_RUNTIME_RUN
  ) {
    policyErrors.push("self-host runtime-surface verification is missing");
  }
  const standalone = named("Verify standalone runtime surface");
  if (
    standalone?.if !== "${{ matrix.name == 'standalone' }}" ||
    hasOwn(standalone, "continue-on-error") ||
    hasOwn(standalone, "shell") ||
    standalone?.run?.trim() !== STANDALONE_RUNTIME_RUN
  ) {
    policyErrors.push("standalone runtime-surface verification is missing");
  }
  const selfHostSmoke = named("Smoke self-host cold start and cached restart");
  if (
    selfHostSmoke?.if !== "${{ matrix.name == 'self-host' }}" ||
    hasOwn(selfHostSmoke, "continue-on-error") ||
    hasOwn(selfHostSmoke, "shell") ||
    selfHostSmoke?.run !==
      "sh scripts/security/smoke-self-host-container.sh local/security-self-host:scan"
  ) {
    policyErrors.push("self-host startup smoke is missing or nonblocking");
  }
  const standaloneSmoke = named("Smoke standalone runtime and migrations");
  if (
    standaloneSmoke?.if !== "${{ matrix.name == 'standalone' }}" ||
    hasOwn(standaloneSmoke, "continue-on-error") ||
    hasOwn(standaloneSmoke, "shell") ||
    standaloneSmoke?.run !==
      "sh scripts/security/smoke-standalone-container.sh local/security-standalone:scan"
  ) {
    policyErrors.push("standalone startup smoke is missing or nonblocking");
  }
  return policyErrors;
}

/**
 * @param {string} name
 * @param {string} text
 */
function validateWorkflow(name, text) {
  if (/^\s*pull_request_target\s*:/m.test(text)) {
    fail(name + ": pull_request_target is prohibited");
  }
  if (/^\s*permissions\s*:\s*write-all\s*$/m.test(text)) {
    fail(name + ": write-all permissions are prohibited");
  }
  for (const match of text.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)) {
    const ref = match[1];
    if (ref && !isPinned(ref)) fail(name + ": unpinned action " + ref);
  }
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (!/uses:\s*actions\/checkout@[0-9a-f]{40}/.test(lines[index])) continue;
    const checkoutBlock = lines.slice(index + 1, index + 8).join("\n");
    if (!/persist-credentials:\s*false/.test(checkoutBlock)) {
      fail(
        name + ": checkout at line " + (index + 1) + " persists credentials",
      );
    }
  }
}
if (process.argv.includes("--self-test")) {
  const cases = [
    ["actions/checkout@11d5960a326750d5838078e36cf38b85af677262", true],
    ["actions/checkout@v4", false],
    ["./.github/actions/local", true],
  ];
  for (const item of cases) {
    if (isPinned(item[0]) !== item[1])
      throw new Error("self-test failed: " + item[0]);
  }
  const fixtureWorkflow = {
    jobs: {
      "container-scan": {
        steps: [
          {
            name: "Verify self-host runtime surface",
            if: "${{ matrix.name == 'self-host' }}",
            run: SELF_HOST_RUNTIME_RUN,
          },
          {
            name: "Verify standalone runtime surface",
            if: "${{ matrix.name == 'standalone' }}",
            run: STANDALONE_RUNTIME_RUN,
          },
          {
            name: "Smoke self-host cold start and cached restart",
            if: "${{ matrix.name == 'self-host' }}",
            run: "sh scripts/security/smoke-self-host-container.sh local/security-self-host:scan",
          },
          {
            name: "Smoke standalone runtime and migrations",
            if: "${{ matrix.name == 'standalone' }}",
            run: "sh scripts/security/smoke-standalone-container.sh local/security-standalone:scan",
          },
          {
            name: "Report all high and critical findings",
            run: TRIVY_REPORT_RUN,
          },
          {
            name: "Block non-exempt high and critical findings",
            run: TRIVY_BLOCK_RUN,
          },
        ],
      },
    },
  };
  const fixture = YAML.stringify(fixtureWorkflow);
  if (containerPolicyErrors(fixture).length !== 0) {
    throw new Error("self-test failed: valid container policy rejected");
  }
  const mutated = (change) => {
    const value = structuredClone(fixtureWorkflow);
    change(value, value.jobs["container-scan"]);
    return YAML.stringify(value);
  };
  const invalidFixtures = [
    fixture.replace(TRIVY_IMAGE, "aquasec/trivy:latest"),
    fixture.replace("--exit-code 1", "--exit-code 0"),
    mutated((_workflow, job) => {
      job["continue-on-error"] = "${{ always() }}";
    }),
    mutated((_workflow, job) => {
      job.steps[5]["continue-on-error"] =
        "${{ github.event_name == 'pull_request' }}";
    }),
    mutated((_workflow, job) => {
      job.steps[5].if = "${{ always() }}";
    }),
    mutated((_workflow, job) => {
      job.steps[5].run += "\ntrue";
    }),
    mutated((workflow) => {
      workflow.defaults = { run: { shell: "bash {0}; true" } };
    }),
    mutated((_workflow, job) => {
      job.defaults = { run: { shell: "bash {0}; true" } };
    }),
    mutated((_workflow, job) => {
      job.steps[0].shell = "bash {0}; true";
    }),
    mutated((_workflow, job) => {
      job.steps[0].run += "\ntrue";
    }),
  ];
  if (
    invalidFixtures.some((item) => containerPolicyErrors(item).length === 0)
  ) {
    throw new Error("self-test failed: false-green container policy accepted");
  }
  console.log("security validator self-test: PASS");
  process.exit(0);
}
const harnessFile = path.join(root, ".security-audit", "harness.json");
/** @typedef {{ schemaVersion?: unknown, cloudflareSkill?: { commit?: unknown }, semgrepConfigs?: unknown, iacScan?: unknown, containerScan?: unknown }} Harness */
/** @type {Harness | null} */
let harness = null;
if (!fs.existsSync(harnessFile)) fail("missing .security-audit/harness.json");
else {
  try {
    const parsed = /** @type {unknown} */ (
      JSON.parse(fs.readFileSync(harnessFile, "utf8"))
    );
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      harness = /** @type {Harness} */ (parsed);
    } else {
      fail("invalid harness.json: top level must be an object");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    fail("invalid harness.json: " + message);
  }
}
if (harness) {
  if (harness.schemaVersion !== 1) fail("harness schemaVersion must be 1");
  if (
    harness.cloudflareSkill?.commit !==
    "ff8913ca900023b4b50b7d0db54fb9c321d7d29f"
  ) {
    fail("Cloudflare skill commit is not pinned");
  }
  if (
    !Array.isArray(harness.semgrepConfigs) ||
    harness.semgrepConfigs.length === 0
  ) {
    fail("Semgrep configs are empty");
  }
  if (harness.iacScan !== false) {
    fail("IaC scan must remain false until a supported IaC artifact exists");
  }
}
const threatFile = path.join(root, "THREAT-MODEL.md");
if (!fs.existsSync(threatFile)) fail("missing THREAT-MODEL.md");
else {
  const text = fs.readFileSync(threatFile, "utf8");
  for (const heading of headings) {
    if (!text.includes(heading)) fail("threat model missing " + heading);
  }
  if (!text.includes("<!-- threat-model-format: 1 -->")) {
    fail("threat model format marker is missing");
  }
}
const workflows = path.join(root, ".github", "workflows");
if (!fs.existsSync(workflows)) fail("missing .github/workflows");
else {
  for (const name of fs
    .readdirSync(workflows)
    .filter((item) => /\.ya?ml$/.test(item))) {
    const text = fs.readFileSync(path.join(workflows, name), "utf8");
    validateWorkflow(name, text);
  }
}
const securityFile = path.join(workflows, "security.yml");
if (!fs.existsSync(securityFile)) fail("missing security.yml");
else {
  const security = fs.readFileSync(securityFile, "utf8");
  for (const job of [
    "program-contract:",
    "gitleaks:",
    "dependency-scan:",
    "sast:",
    "zizmor:",
    "security-required:",
  ])
    if (!security.includes("  " + job)) fail("security.yml missing " + job);
  if (
    Boolean(harness?.containerScan) !== security.includes("  container-scan:")
  ) {
    fail("container scan does not match repository artifacts");
  }
  if (harness?.containerScan) {
    for (const error of containerPolicyErrors(security)) fail(error);
    const smokeContracts = [
      {
        file: "scripts/security/smoke-self-host-container.sh",
        markers: [
          "set -eu",
          "Building client + server",
          "docker restart",
          "Reusing existing build",
          'fetch("https://example.com")',
        ],
      },
      {
        file: "scripts/security/smoke-standalone-container.sh",
        markers: [
          "set -eu",
          "rustfs/rustfs:1.0.3@sha256:9ca9559533b537d10482fe923288b676ad08f92a7069d9a17327fbae3cab688b",
          "/opt/standalone/init.sh",
          "storage-http.mjs health",
          'fetch("https://example.com")',
          "celld --version",
        ],
      },
    ];
    for (const contract of smokeContracts) {
      const smokeFile = path.join(root, contract.file);
      if (!fs.existsSync(smokeFile)) {
        fail(`missing ${contract.file}`);
        continue;
      }
      const smoke = fs.readFileSync(smokeFile, "utf8");
      for (const marker of contract.markers) {
        if (!smoke.includes(marker)) {
          fail(`${contract.file} is missing ${marker}`);
        }
      }
      if (
        contract.file.endsWith("smoke-standalone-container.sh") &&
        smoke.includes("docker volume create")
      ) {
        fail(`${contract.file} must preserve Docker volume copy-up semantics`);
      }
    }
    const reportValidator = path.join(
      root,
      "scripts/security/validate-trivy-report.mjs",
    );
    if (!fs.existsSync(reportValidator)) {
      fail("missing scripts/security/validate-trivy-report.mjs");
    } else {
      const validatorText = fs.readFileSync(reportValidator, "utf8");
      for (const marker of [
        "outside the approved package/version scope",
        "now has fixed version",
        "is exempted but absent",
      ]) {
        if (!validatorText.includes(marker)) {
          fail(`Trivy report validator is missing ${marker}`);
        }
      }
    }
    const ignoreFile = path.join(root, ".trivyignore.yaml");
    if (!fs.existsSync(ignoreFile)) fail("missing .trivyignore.yaml");
    else {
      const ignored = YAML.parse(fs.readFileSync(ignoreFile, "utf8"));
      const topLevelKeys =
        ignored && typeof ignored === "object" && !Array.isArray(ignored)
          ? Object.keys(ignored)
          : [];
      if (topLevelKeys.length !== 1 || topLevelKeys[0] !== "vulnerabilities") {
        fail("Trivy exception file may contain only vulnerabilities");
      }
      const vulnerabilities = ignored?.vulnerabilities;
      if (!Array.isArray(vulnerabilities) || vulnerabilities.length === 0) {
        fail("Trivy exceptions must be a nonempty vulnerability list");
      } else {
        const ids = new Set();
        const now = new Date();
        const maximum = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);
        for (const item of vulnerabilities) {
          const itemKeys =
            item && typeof item === "object" && !Array.isArray(item)
              ? Object.keys(item)
              : [];
          if (
            itemKeys.some(
              (key) =>
                !["id", "purls", "statement", "expired_at"].includes(key),
            )
          ) {
            fail(`Trivy exception ${item?.id ?? "unknown"} has unknown fields`);
          }
          if (typeof item?.id !== "string" || ids.has(item.id)) {
            fail("Trivy exception IDs must be unique strings");
          }
          ids.add(item?.id);
          const expectedPurls = EXPECTED_TRIVY_EXCEPTIONS.get(item?.id);
          if (
            !Array.isArray(item?.purls) ||
            !expectedPurls ||
            item.purls.length !== expectedPurls.length ||
            expectedPurls.some((purl) => !item.purls.includes(purl))
          ) {
            fail(
              `Trivy exception ${item?.id ?? "unknown"} must match reviewed package versions`,
            );
          }
          if (typeof item?.statement !== "string" || !item.statement.trim()) {
            fail(`Trivy exception ${item?.id ?? "unknown"} needs a statement`);
          }
          const expiry = new Date(`${item?.expired_at}T23:59:59Z`);
          if (!Number.isFinite(expiry.getTime()) || expiry <= now) {
            fail(`Trivy exception ${item?.id ?? "unknown"} is expired`);
          } else if (expiry > maximum) {
            fail(`Trivy exception ${item?.id ?? "unknown"} exceeds 31 days`);
          }
        }
        if (
          ids.size !== EXPECTED_TRIVY_EXCEPTIONS.size ||
          [...EXPECTED_TRIVY_EXCEPTIONS.keys()].some((id) => !ids.has(id))
        ) {
          fail("Trivy exceptions must match the reviewed residual CVE set");
        }
      }
    }
  }
}
if (errors.length) {
  for (const error of errors) console.error("ERROR: " + error);
  process.exit(1);
}
console.log("repository security program: PASS");
