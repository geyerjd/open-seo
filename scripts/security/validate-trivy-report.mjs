#!/usr/bin/env node
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import process from "node:process";
import YAML from "yaml";

function parsePurl(value, allowTargetQualifiers = false) {
  const match = /^pkg:deb\/debian\/([^@?]+)@([^?]+)(?:\?(.*))?$/.exec(value);
  if (!match) throw new Error(`unsupported exception PURL: ${value}`);
  const qualifiers = new URLSearchParams(match[3] ?? "");
  const unknown = [...qualifiers.keys()].filter((key) => key !== "epoch");
  if (!allowTargetQualifiers && unknown.length) {
    throw new Error(`exception PURL has unsupported qualifiers: ${value}`);
  }
  return [
    decodeURIComponent(match[1]),
    decodeURIComponent(match[2]),
    qualifiers.get("epoch") ?? "",
  ].join("|");
}

export function validateReport(report, ignore) {
  const errors = [];
  const expected = new Map();
  for (const exception of ignore?.vulnerabilities ?? []) {
    if (!Array.isArray(exception.purls) || exception.purls.length === 0) {
      errors.push(
        `${exception.id ?? "unknown"} must have package/version PURLs`,
      );
      continue;
    }
    const keys = new Set();
    for (const purl of exception.purls) {
      try {
        keys.add(parsePurl(purl));
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }
    expected.set(exception.id, keys);
  }

  const observed = new Map([...expected].map(([id]) => [id, new Set()]));
  for (const result of report?.Results ?? []) {
    for (const finding of result?.Vulnerabilities ?? []) {
      if (!["HIGH", "CRITICAL"].includes(finding?.Severity)) continue;
      const id = finding.VulnerabilityID;
      const purl = finding?.PkgIdentifier?.PURL;
      const summary = `${id} ${finding.PkgName}@${finding.InstalledVersion}`;
      console.log(
        `${summary} fixed=${finding.FixedVersion || "none"} severity=${finding.Severity}`,
      );
      if (!expected.has(id)) continue;
      let key;
      try {
        key = parsePurl(purl, true);
      } catch (error) {
        errors.push(
          `${summary}: ${error instanceof Error ? error.message : String(error)}`,
        );
        continue;
      }
      if (!expected.get(id).has(key)) {
        errors.push(`${summary} is outside the approved package/version scope`);
        continue;
      }
      observed.get(id).add(key);
      if (
        typeof finding.FixedVersion === "string" &&
        finding.FixedVersion.trim()
      ) {
        errors.push(`${summary} now has fixed version ${finding.FixedVersion}`);
      }
    }
  }

  for (const [id, keys] of expected) {
    for (const key of keys) {
      if (!observed.get(id)?.has(key)) {
        errors.push(
          `${id} ${key} is exempted but absent from the severe-finding report`,
        );
      }
    }
  }
  return errors;
}

function selfTest() {
  const ignore = {
    vulnerabilities: [
      {
        id: "CVE-TEST",
        purls: ["pkg:deb/debian/libexample@1.2.3%2Bdeb12u1"],
      },
    ],
  };
  const finding = {
    VulnerabilityID: "CVE-TEST",
    PkgName: "libexample",
    InstalledVersion: "1.2.3+deb12u1",
    FixedVersion: "",
    Severity: "HIGH",
    PkgIdentifier: {
      PURL: "pkg:deb/debian/libexample@1.2.3%2Bdeb12u1?arch=amd64&distro=debian-12.15",
    },
  };
  const report = { Results: [{ Vulnerabilities: [finding] }] };
  if (validateReport(report, ignore).length) {
    throw new Error("self-test rejected an exact package/version exception");
  }
  const fixed = structuredClone(report);
  fixed.Results[0].Vulnerabilities[0].FixedVersion = "1.2.4";
  if (
    !validateReport(fixed, ignore).some((error) =>
      error.includes("fixed version"),
    )
  ) {
    throw new Error("self-test accepted a fixable exception");
  }
  const drifted = structuredClone(report);
  drifted.Results[0].Vulnerabilities[0].PkgIdentifier.PURL =
    "pkg:deb/debian/libother@1.2.3%2Bdeb12u1?arch=amd64";
  if (
    !validateReport(drifted, ignore).some((error) => error.includes("outside"))
  ) {
    throw new Error("self-test accepted package drift");
  }
  if (
    !validateReport({ Results: [] }, ignore).some((error) =>
      error.includes("absent"),
    )
  ) {
    throw new Error("self-test accepted a stale exception");
  }
  console.log("Trivy report validator self-test: PASS");
}

async function main() {
  if (process.argv.includes("--self-test")) return selfTest();
  const [reportPath, ignorePath] = process.argv.slice(2);
  if (!reportPath || !ignorePath) {
    throw new Error(
      "usage: validate-trivy-report.mjs <report.json> <ignore.yaml>",
    );
  }
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  const ignore = YAML.parse(fs.readFileSync(ignorePath, "utf8"));
  const errors = validateReport(report, ignore);
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("Trivy residual-risk contract: PASS");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
