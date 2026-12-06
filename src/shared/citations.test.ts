import { describe, expect, it } from "vitest";
import { compareNap } from "./citations";

describe("citation NAP comparison", () => {
  it("folds name punctuation and legal suffixes", () => {
    expect(compareNap("name", "Acme & Sons, LLC", "ACME Sons Inc.", "US")).toBe(
      "match",
    );
  });
  it("compares US phone and ZIP formats", () => {
    expect(compareNap("phone", "+1 212 555 0101", "(212) 555-0101", "US")).toBe(
      "match",
    );
    expect(compareNap("postcode", "10001-1234", "100011234", "US")).toBe(
      "match",
    );
  });
  it("does not silently accept different suites or unsupported country phone formats", () => {
    expect(
      compareNap("address", "10 Main St Ste 2", "10 Main Street Suite 3", "US"),
    ).toBe("mismatch");
    expect(compareNap("address", "10 Main St", "11 Main Street", "US")).toBe(
      "mismatch",
    );
    expect(
      compareNap("phone", "+44 20 1234 5678", "+44 20 1234 5678", "GB"),
    ).toBe("unverified");
  });
  it("distinguishes missing evidence and accepted variants", () => {
    expect(compareNap("name", "Acme", null, "US")).toBe("missing");
    expect(
      compareNap("name", "Acme", "Acme Bakery", "US", ["Acme Bakery"]),
    ).toBe("match");
  });
});
