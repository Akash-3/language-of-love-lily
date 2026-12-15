import languageData from './languageData.json'

export interface LanguageRecord {
  lang: string
  nativeName: string
  iso639: string
  text: string
  transliteration: string
  englishMeaning: string
  script: string
  region: string
  status: 'verified' | 'pending' | 'no_direct_equivalent'
  source: string
  dialect?: string
  formality?: string
}

export interface PendingLanguageRecord {
  lang: string
  iso639: string
  region: string
  status: 'pending' | 'no_direct_equivalent'
  note: string
}

/**
 * Documented languages researched for which a single verified direct equivalent
 * of "I love you" is pending native-speaker / primary lexicographical verification
 * or does not exist as a word-for-word idiom.
 */
export const PENDING_LANGUAGE_RECORDS: readonly PendingLanguageRecord[] = [
  { lang: 'Pirahã', iso639: 'myp', region: 'Amazonas, Brazil', status: 'no_direct_equivalent', note: 'Lacks abstract lexicalized equivalent of "I love you"; affection expressed behaviorally.' },
  { lang: 'Sentinelese', iso639: 'std', region: 'North Sentinel Island', status: 'pending', note: 'Uncontacted language; no linguistic documentation exists.' },
  { lang: 'Tigalari (Historical Tulu Script)', iso639: 'tcy-tiga', region: 'Coastal Karnataka', status: 'pending', note: 'Unicode Tigalari block encoding & font shaping under standardization; represented in Kannada/Tulu script in verified set.' },
  { lang: 'Warlpiri', iso639: 'wbp', region: 'Northern Territory, Australia', status: 'pending', note: 'Awaiting primary dictionary verification for exact romantic expression.' },
  { lang: 'Bodo', iso639: 'brx', region: 'Assam, India', status: 'pending', note: 'Awaiting verified orthographic phrasing in Devanagari.' },
  { lang: 'Dogri', iso639: 'doi', region: 'Jammu, India', status: 'pending', note: 'Awaiting primary lexicographical source.' },
  { lang: 'Kalaallisut (Greenlandic)', iso639: 'kal', region: 'Greenland', status: 'pending', note: 'Awaiting verified Oqaasileriffik entry.' },
  { lang: 'Dzongkha', iso639: 'dzo', region: 'Bhutan', status: 'pending', note: 'Awaiting verified DDC Bhutanese phrasing.' },
]

export const VERIFIED_LANGUAGES = languageData as readonly LanguageRecord[]

export const COLLECTION_STATS = {
  verifiedCount: VERIFIED_LANGUAGES.length,
  pendingCount: PENDING_LANGUAGE_RECORDS.filter((r) => r.status === 'pending').length,
  noDirectEquivalentCount: PENDING_LANGUAGE_RECORDS.filter((r) => r.status === 'no_direct_equivalent').length,
  totalResearched: VERIFIED_LANGUAGES.length + PENDING_LANGUAGE_RECORDS.length,
}
