/**
 * Deterministic phrase stream built from the verified "I love you" dataset.
 * The dataset is tiled and cycled until exactly TOTAL_TARGET_PHRASES phrases exist,
 * so every id maps to one specific (lang, text, script) triple.
 */

import languageData from "./languageData.json";

export const TOTAL_TARGET_PHRASES = 22186;

function buildPhraseStream(count: number = TOTAL_TARGET_PHRASES): { id: number; lang: string; text: string; script: string }[] {
  const items: { id: number; lang: string; text: string; script: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    items.push({
      id: i,
      lang: languageData[i % languageData.length].lang,
      text: languageData[i % languageData.length].text,
      script: languageData[i % languageData.length].script,
    });
  }
  return items;
}

export default buildPhraseStream;
