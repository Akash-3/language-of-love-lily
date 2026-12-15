import { describe, expect, it } from "vitest";

import buildPhraseStream, { TOTAL_TARGET_PHRASES } from "../src/data/phraseStream";
import languageData from "../src/data/languageData.json";
import { COLLECTION_STATS, PENDING_LANGUAGE_RECORDS } from "../src/data/languageCatalog";

describe("language dataset", () => {
  it("has a rich, unique set of verified global languages starting with Tulu, Odia, English", () => {
    const langs = new Set(languageData.map((entry) => entry.lang));
    expect(langs.size).toBeGreaterThanOrEqual(100);
    expect(langs.size).toBe(languageData.length);
    expect(languageData[0].lang).toBe("Tulu");
    expect(languageData[1].lang).toBe("Odia");
    expect(languageData[2].lang).toBe("English");
  });

  it("contains valid UTF-8 text and provenance metadata for every verified entry", () => {
    for (const entry of languageData) {
      expect(entry.text).toBeDefined();
      expect(entry.text.length).toBeGreaterThan(0);
      expect(entry.status).toBe("verified");
      expect(entry.source.length).toBeGreaterThan(0);
    }
    expect(COLLECTION_STATS.verifiedCount).toBe(languageData.length);
    expect(COLLECTION_STATS.totalResearched).toBe(
      languageData.length + PENDING_LANGUAGE_RECORDS.length
    );
  });

  it("builds exactly the target number of phrases", () => {
    expect(buildPhraseStream().length).toBe(TOTAL_TARGET_PHRASES);
  });
});
