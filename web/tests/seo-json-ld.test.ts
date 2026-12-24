import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { serializeJsonLd } from "../src/lib/seo";

describe("serializeJsonLd", () => {
  it("keeps attacker-controlled text inside the JSON-LD script", () => {
    const payload = {
      name: '</script><script data-pwned="true">alert(1)</script>',
      separators: "line\u2028paragraph\u2029",
    };

    const serialized = serializeJsonLd(payload);
    const markup = renderToStaticMarkup(
      createElement("script", { type: "application/ld+json" }, serialized),
    );
    const scriptBody = markup.slice(
      markup.indexOf(">") + 1,
      -"</script>".length,
    );

    expect(serialized).not.toContain("<");
    expect(serialized).not.toContain("\u2028");
    expect(serialized).not.toContain("\u2029");
    expect(JSON.parse(serialized)).toEqual(payload);
    expect(markup).not.toContain("<script data-pwned");
    expect(JSON.parse(scriptBody)).toEqual(payload);
  });
});
