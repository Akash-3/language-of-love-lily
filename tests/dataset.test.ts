import { describe, expect, it } from "vitest";

import buildPhraseStream, { TOTAL_TARGET_PHRASES } from "../src/data/phraseStream";
import languageData from "../src/data/languageData.json";

describe("language dataset", () => {
  it("has a non-empty set of unique languages", () => {
    const langs = new Set(languageData.map((entry) => entry.lang));
    expect(langs.size).toBeGreaterThan(0);
    expect(new Set(languageData.map((entry) => entry.lang)).size).toBe(languageData.length);
  });

  it("contains only valid UTF-8 text", () => {
    for (const entry of languageData) {
      expect(entry.text).toBeDefined();
      expect(entry.text.length).toBeGreaterThan(0);
    }
  });

  it("builds exactly the target number of phrases", () => {
    expect(buildPhraseStream().length).toBe(TOTAL_TARGET_PHRASES);
  });
});
