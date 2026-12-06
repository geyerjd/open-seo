type NapField = "name" | "address" | "postcode" | "phone";
type MatchState = "match" | "mismatch" | "missing" | "unverified";

const legalSuffixes = new Set([
  "llc",
  "inc",
  "incorporated",
  "ltd",
  "corp",
  "corporation",
]);
const addressWords: Record<string, string> = {
  st: "street",
  rd: "road",
  ave: "avenue",
  blvd: "boulevard",
  dr: "drive",
  ln: "lane",
  ste: "suite",
  apt: "apartment",
  n: "north",
  s: "south",
  e: "east",
  w: "west",
};

function words(value: string): string[] {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function houseNumber(value: string): string | undefined {
  return /^\d+[a-z]?\b/.exec(value)?.[0];
}

function suite(value: string): string | undefined {
  return /\b(?:suite|apartment)\s+\w+\b/.exec(value)?.[0];
}

function normalizeNap(
  field: NapField,
  value: string,
  country: string,
): string | null {
  if (!value.trim()) return null;
  if (field === "name") {
    const parts = words(value);
    while (parts.length > 1 && legalSuffixes.has(parts[parts.length - 1]))
      parts.pop();
    return parts.join(" ");
  }
  if (field === "address")
    return words(value)
      .map((word) => addressWords[word] ?? word)
      .join(" ");
  if (country !== "US") return null;
  if (field === "postcode") {
    const compact = value.toUpperCase().replace(/\s+/g, "");
    return /^\d{5}(?:-?\d{4})?$/.test(compact)
      ? compact.replace(/^(\d{5})(\d{4})$/, "$1-$2")
      : null;
  }
  const digits = value.replace(/\D/g, "");
  const national =
    digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return national.length === 10 && /^[2-9]\d{2}[2-9]\d{6}$/.test(national)
    ? `+1${national}`
    : null;
}

/** A conservative comparison: only normalized equality proves a match. */
export function compareNap(
  field: NapField,
  canonical: string,
  observed: string | null | undefined,
  country: string,
  acceptedVariants: string[] = [],
): MatchState {
  if (!observed?.trim()) return "missing";
  const actual = normalizeNap(field, observed, country);
  const expected = [canonical, ...acceptedVariants].map((value) =>
    normalizeNap(field, value, country),
  );
  if (!actual || expected.some((value) => !value)) return "unverified";
  if (expected.includes(actual)) return "match";
  if (field === "address") {
    const definitelyDifferent = expected.every(
      (value) =>
        value &&
        ((houseNumber(value) &&
          houseNumber(actual) &&
          houseNumber(value) !== houseNumber(actual)) ||
          (suite(value) && suite(actual) && suite(value) !== suite(actual))),
    );
    return definitelyDifferent ? "mismatch" : "unverified";
  }
  return "mismatch";
}
