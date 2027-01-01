import type { DeduplicatedWord, TypingSentence } from '../types';
import { enrichWordsInDemoMode } from '../services/demoDictionary';

/**
 * Standard Dachen (大千) Zhuyin layout mapped from physical US QWERTY keyboard `KeyboardEvent.code`
 * (macOS / Windows / Linux physical key positions, independent of OS IME state or Caps Lock).
 *
 * Tone keys:
 *  - Tone 1: Space (' ')
 *  - Tone 2: Digit6 ('ˊ')
 *  - Tone 3: Digit3 ('ˇ')
 *  - Tone 4: Digit4 ('ˋ')
 *  - Neutral (Tone 5): Digit7 ('˙')
 */
export const DACHEN_CODE_TO_ZHUYIN: Record<string, string> = {
  // Row 1 (Number row)
  Digit1: 'ㄅ',
  Digit2: 'ㄉ',
  Digit3: 'ˇ',
  Digit4: 'ˋ',
  Digit5: 'ㄓ',
  Digit6: 'ˊ',
  Digit7: '˙',
  Digit8: 'ㄚ',
  Digit9: 'ㄞ',
  Digit0: 'ㄢ',
  Minus: 'ㄦ',

  // Row 2 (QWERTY)
  KeyQ: 'ㄆ',
  KeyW: 'ㄊ',
  KeyE: 'ㄍ',
  KeyR: 'ㄐ',
  KeyT: 'ㄔ',
  KeyY: 'ㄗ',
  KeyU: 'ㄧ',
  KeyI: 'ㄛ',
  KeyO: 'ㄟ',
  KeyP: 'ㄣ',

  // Row 3 (ASDF)
  KeyA: 'ㄇ',
  KeyS: 'ㄋ',
  KeyD: 'ㄎ',
  KeyF: 'ㄑ',
  KeyG: 'ㄕ',
  KeyH: 'ㄘ',
  KeyJ: 'ㄨ',
  KeyK: 'ㄜ',
  KeyL: 'ㄠ',
  Semicolon: 'ㄤ',

  // Row 4 (ZXCV)
  KeyZ: 'ㄈ',
  KeyX: 'ㄌ',
  KeyC: 'ㄏ',
  KeyV: 'ㄒ',
  KeyB: 'ㄖ',
  KeyN: 'ㄙ',
  KeyM: 'ㄩ',
  Comma: 'ㄝ',
  Period: 'ㄡ',
  Slash: 'ㄥ',

  // Tone 1
  Space: ' ',
};

/** Fallback map by lowercase US key label when `event.code` is unavailable (e.g. synthetic events) */
export const DACHEN_KEY_TO_ZHUYIN: Record<string, string> = {
  '1': 'ㄅ',
  '2': 'ㄉ',
  '3': 'ˇ',
  '4': 'ˋ',
  '5': 'ㄓ',
  '6': 'ˊ',
  '7': '˙',
  '8': 'ㄚ',
  '9': 'ㄞ',
  '0': 'ㄢ',
  '-': 'ㄦ',
  q: 'ㄆ',
  w: 'ㄊ',
  e: 'ㄍ',
  r: 'ㄐ',
  t: 'ㄔ',
  y: 'ㄗ',
  u: 'ㄧ',
  i: 'ㄛ',
  o: 'ㄟ',
  p: 'ㄣ',
  a: 'ㄇ',
  s: 'ㄋ',
  d: 'ㄎ',
  f: 'ㄑ',
  g: 'ㄕ',
  h: 'ㄘ',
  j: 'ㄨ',
  k: 'ㄜ',
  l: 'ㄠ',
  ';': 'ㄤ',
  z: 'ㄈ',
  x: 'ㄌ',
  c: 'ㄏ',
  v: 'ㄒ',
  b: 'ㄖ',
  n: 'ㄙ',
  m: 'ㄩ',
  ',': 'ㄝ',
  '.': 'ㄡ',
  '/': 'ㄥ',
  ' ': ' ',
};

/** Reverse lookup: Zhuyin symbol -> friendly physical US Mac keycap label */
export const ZHUYIN_TO_US_KEYCAP: Record<string, string> = {
  'ㄅ': '1',
  'ㄉ': '2',
  'ˇ': '3',
  'ˋ': '4',
  'ㄓ': '5',
  'ˊ': '6',
  '˙': '7',
  'ㄚ': '8',
  'ㄞ': '9',
  'ㄢ': '0',
  'ㄦ': '-',
  'ㄆ': 'Q',
  'ㄊ': 'W',
  'ㄍ': 'E',
  'ㄐ': 'R',
  'ㄔ': 'T',
  'ㄗ': 'Y',
  'ㄧ': 'U',
  'ㄛ': 'I',
  'ㄟ': 'O',
  'ㄣ': 'P',
  'ㄇ': 'A',
  'ㄋ': 'S',
  'ㄎ': 'D',
  'ㄑ': 'F',
  'ㄕ': 'G',
  'ㄘ': 'H',
  'ㄨ': 'J',
  'ㄜ': 'K',
  'ㄠ': 'L',
  'ㄤ': ';',
  'ㄈ': 'Z',
  'ㄌ': 'X',
  'ㄏ': 'C',
  'ㄒ': 'V',
  'ㄖ': 'B',
  'ㄙ': 'N',
  'ㄩ': 'M',
  'ㄝ': ',',
  'ㄡ': '.',
  'ㄥ': '/',
  ' ': 'Space',
};

export interface DachenKeyboardRow {
  rowName: string;
  keys: { usKey: string; zhuyin: string; isTone?: boolean }[];
}

export const DACHEN_KEYBOARD_ROWS: DachenKeyboardRow[] = [
  {
    rowName: 'Numbers',
    keys: [
      { usKey: '1', zhuyin: 'ㄅ' },
      { usKey: '2', zhuyin: 'ㄉ' },
      { usKey: '3', zhuyin: 'ˇ', isTone: true },
      { usKey: '4', zhuyin: 'ˋ', isTone: true },
      { usKey: '5', zhuyin: 'ㄓ' },
      { usKey: '6', zhuyin: 'ˊ', isTone: true },
      { usKey: '7', zhuyin: '˙', isTone: true },
      { usKey: '8', zhuyin: 'ㄚ' },
      { usKey: '9', zhuyin: 'ㄞ' },
      { usKey: '0', zhuyin: 'ㄢ' },
      { usKey: '-', zhuyin: 'ㄦ' },
    ],
  },
  {
    rowName: 'QWERTY',
    keys: [
      { usKey: 'Q', zhuyin: 'ㄆ' },
      { usKey: 'W', zhuyin: 'ㄊ' },
      { usKey: 'E', zhuyin: 'ㄍ' },
      { usKey: 'R', zhuyin: 'ㄐ' },
      { usKey: 'T', zhuyin: 'ㄔ' },
      { usKey: 'Y', zhuyin: 'ㄗ' },
      { usKey: 'U', zhuyin: 'ㄧ' },
      { usKey: 'I', zhuyin: 'ㄛ' },
      { usKey: 'O', zhuyin: 'ㄟ' },
      { usKey: 'P', zhuyin: 'ㄣ' },
    ],
  },
  {
    rowName: 'ASDF',
    keys: [
      { usKey: 'A', zhuyin: 'ㄇ' },
      { usKey: 'S', zhuyin: 'ㄋ' },
      { usKey: 'D', zhuyin: 'ㄎ' },
      { usKey: 'F', zhuyin: 'ㄑ' },
      { usKey: 'G', zhuyin: 'ㄕ' },
      { usKey: 'H', zhuyin: 'ㄘ' },
      { usKey: 'J', zhuyin: 'ㄨ' },
      { usKey: 'K', zhuyin: 'ㄜ' },
      { usKey: 'L', zhuyin: 'ㄠ' },
      { usKey: ';', zhuyin: 'ㄤ' },
    ],
  },
  {
    rowName: 'ZXCV',
    keys: [
      { usKey: 'Z', zhuyin: 'ㄈ' },
      { usKey: 'X', zhuyin: 'ㄌ' },
      { usKey: 'C', zhuyin: 'ㄏ' },
      { usKey: 'V', zhuyin: 'ㄒ' },
      { usKey: 'B', zhuyin: 'ㄖ' },
      { usKey: 'N', zhuyin: 'ㄙ' },
      { usKey: 'M', zhuyin: 'ㄩ' },
      { usKey: ',', zhuyin: 'ㄝ' },
      { usKey: '.', zhuyin: 'ㄡ' },
      { usKey: '/', zhuyin: 'ㄥ' },
    ],
  },
];

const INITIALS = new Set([
  'ㄅ', 'ㄆ', 'ㄇ', 'ㄈ',
  'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ',
  'ㄍ', 'ㄎ', 'ㄏ',
  'ㄐ', 'ㄑ', 'ㄒ',
  'ㄓ', 'ㄔ', 'ㄕ', 'ㄖ',
  'ㄗ', 'ㄘ', 'ㄙ',
]);

const MEDIALS = new Set(['ㄧ', 'ㄨ', 'ㄩ']);

const FINALS = new Set([
  'ㄚ', 'ㄛ', 'ㄜ', 'ㄝ',
  'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ',
  'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ',
  'ㄦ',
]);

const TONES = new Set(['ˊ', 'ˇ', 'ˋ', '˙']);

export interface ParsedZhuyinSyllable {
  /** Display string (e.g. "ㄐㄧㄝˊ" or "ㄉㄜ˙") */
  display: string;
  initial?: string;
  medial?: string;
  final?: string;
  /** ' ' for Tone 1, or 'ˊ' | 'ˇ' | 'ˋ' | '˙' */
  tone: string;
  /** Strict keystroke sequence: [initial?, medial?, final?, tone] */
  expectedKeys: string[];
}

/**
 * Map a raw browser KeyboardEvent (`code` and `key`) from a physical US keyboard
 * to its standard Dachen Zhuyin symbol (or null if unmapped / modifier pressed).
 */
export function mapKeyEventToDachenSymbol(
  e: Pick<KeyboardEvent, 'code' | 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>
): string | null {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  if (e.code && DACHEN_CODE_TO_ZHUYIN[e.code] !== undefined) {
    return DACHEN_CODE_TO_ZHUYIN[e.code];
  }
  const lower = (e.key ?? '').toLowerCase();
  if (DACHEN_KEY_TO_ZHUYIN[lower] !== undefined) {
    return DACHEN_KEY_TO_ZHUYIN[lower];
  }
  return null;
}

/**
 * Parse a Zhuyin syllable string (e.g., "ㄐㄧㄝˊ", "˙ㄉㄜ", "ㄉㄜ˙", "ㄓ") into
 * the strict Dachen typing order: initial -> medial -> final -> tone.
 * Tone 1 has no mark in text and is represented by ' ' (Space) as the final required keystroke.
 */
export function parseZhuyinSyllable(raw: string): ParsedZhuyinSyllable {
  // Handle slash variants like "ㄓㄜˋ / ㄓㄟˋ" by taking the primary reading
  const primary = raw.split('/')[0].trim();
  let initial: string | undefined;
  let medial: string | undefined;
  let final: string | undefined;
  let tone = ' ';

  for (const ch of primary) {
    if (INITIALS.has(ch) && !initial) {
      initial = ch;
    } else if (MEDIALS.has(ch) && !medial) {
      medial = ch;
    } else if (FINALS.has(ch) && !final) {
      final = ch;
    } else if (TONES.has(ch)) {
      tone = ch;
    }
  }

  const expectedKeys: string[] = [];
  if (initial) expectedKeys.push(initial);
  if (medial) expectedKeys.push(medial);
  if (final) expectedKeys.push(final);
  expectedKeys.push(tone);

  const body = `${initial ?? ''}${medial ?? ''}${final ?? ''}`;
  const display = tone === ' ' ? body : `${body}${tone}`;

  return {
    display: display || primary,
    initial,
    medial,
    final,
    tone,
    expectedKeys,
  };
}

/** Pretty symbol shown inside the typing box (renders Tone 1 Space visibly as `␣`) */
export function formatZhuyinKeySymbol(symbol: string): string {
  return symbol === ' ' ? '␣' : symbol;
}

export interface TypedKeystroke {
  symbol: string;
  correct: boolean;
}

export interface KeystrokeEvaluationResult {
  nextTyped: TypedKeystroke[];
  isCorrectKeystroke: boolean;
  charCompleted: boolean;
}

/**
 * Evaluate a single Dachen Zhuyin symbol keystroke against the target character's
 * strict ordered sequence (`initial -> medial -> final -> tone`).
 *
 * Rules:
 * - A keystroke is correct ONLY if all prior symbols in the buffer are correct AND
 *   the pressed symbol exactly matches `expectedKeys[currentTyped.length]`.
 * - Incorrect symbols are appended in red (`correct: false`) and must be Backspaced
 *   before the character can complete.
 */
export function evaluateZhuyinKeystroke(
  currentTyped: TypedKeystroke[],
  pressedSymbol: string,
  expectedKeys: string[]
): KeystrokeEvaluationResult {
  const hasPriorError = currentTyped.some((t) => !t.correct);
  const idx = currentTyped.length;
  const expected = expectedKeys[idx];

  if (!hasPriorError && expected !== undefined && pressedSymbol === expected) {
    const nextTyped = [...currentTyped, { symbol: pressedSymbol, correct: true }];
    return {
      nextTyped,
      isCorrectKeystroke: true,
      charCompleted: nextTyped.length === expectedKeys.length,
    };
  }

  // Allow up to expectedKeys.length + 2 buffered error symbols so typing feedback stays readable
  const capped =
    currentTyped.length >= expectedKeys.length + 2
      ? currentTyped
      : [...currentTyped, { symbol: pressedSymbol, correct: false }];

  return {
    nextTyped: capped,
    isCorrectKeystroke: false,
    charCompleted: false,
  };
}

export interface TypingCharSlot {
  id: string;
  char: string;
  isPunctuation: boolean;
  /** Index of the whole word this character belongs to (for Struggle List & WPM tracking) */
  wordIndex: number;
  wordHanzi: string;
  wordZhuyin: string;
  wordMeaning?: string;
  isLastCharOfWord: boolean;
  /** Parsed Zhuyin syllable for non-punctuation Hanzi characters */
  syllable?: ParsedZhuyinSyllable;
}

const HANZI_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

/**
 * Split a Zhuyin string into per-character syllables, handling both space-separated
 * ("ㄐㄧㄝˊ ㄩㄣˋ") and compact unspaced ("ㄐㄧㄝˊㄩㄣˋ") forms safely.
 */
export function splitZhuyinIntoSyllables(rawZhuyin: string): string[] {
  const primary = rawZhuyin.split('/')[0].trim();
  if (!primary) return [];
  const spaceSplit = primary.split(/\s+/).filter(Boolean);
  if (spaceSplit.length > 1) return spaceSplit;

  // Fallback regex split if syllables were concatenated without spaces
  const regexMatches = primary.match(
    /˙?[ㄅ-ㄙ]?[ㄧㄨㄩ]?[ㄚ-ㄦ]?[ˊˇˋ˙]?/g
  )?.filter((s) => s.length > 0 && /[ㄅ-ㄩㄚ-ㄦ]/.test(s));

  return regexMatches && regexMatches.length > 0 ? regexMatches : spaceSplit;
}

/**
 * Flatten a whole-word tokenized TypingSentence into per-character typing slots.
 * Punctuation, spaces, and non-Hanzi symbols are marked `isPunctuation: true` so
 * the typing cursor automatically skips them.
 */
export function flattenSentenceToTypingChars(
  sentence: TypingSentence,
  localLookup?: Map<string, DeduplicatedWord>
): TypingCharSlot[] {
  const slots: TypingCharSlot[] = [];
  let wordCounter = 0;

  for (let tIdx = 0; tIdx < sentence.tokens.length; tIdx += 1) {
    const token = sentence.tokens[tIdx];
    const text = token.text.trim();
    if (!text) continue;

    if (token.isPunctuation || !HANZI_RE.test(text)) {
      slots.push({
        id: `${sentence.id}-p-${tIdx}`,
        char: text,
        isPunctuation: true,
        wordIndex: -1,
        wordHanzi: text,
        wordZhuyin: '',
        isLastCharOfWord: false,
      });
      continue;
    }

    const chars = Array.from(text);
    const hanziIndices = chars
      .map((c, idx) => (HANZI_RE.test(c) ? idx : -1))
      .filter((idx) => idx >= 0);

    const localEntry = localLookup?.get(text);
    const wordZhuyinRaw = (localEntry?.zhuyin || token.zhuyin || '').trim();
    const wordMeaning = token.meaning || localEntry?.meaning;
    let syllables = splitZhuyinIntoSyllables(wordZhuyinRaw);

    // If syllable count does not match Hanzi count, fill per-character from localLookup / demo dict
    if (syllables.length !== hanziIndices.length) {
      syllables = hanziIndices.map((charPos) => {
        const ch = chars[charPos];
        const fromLocal = localLookup?.get(ch)?.zhuyin;
        if (fromLocal) return splitZhuyinIntoSyllables(fromLocal)[0] ?? fromLocal;
        const fromDemo = enrichWordsInDemoMode([{ hanzi: ch, zhuyin: '', pinyin: '', meaning: '' }])[0]?.zhuyin;
        if (fromDemo) return splitZhuyinIntoSyllables(fromDemo)[0] ?? fromDemo;
        return '';
      });
    }

    const thisWordIndex = wordCounter;
    wordCounter += 1;
    const lastHanziPos = hanziIndices[hanziIndices.length - 1];

    let sylCursor = 0;
    for (let cIdx = 0; cIdx < chars.length; cIdx += 1) {
      const ch = chars[cIdx];
      if (!HANZI_RE.test(ch)) {
        slots.push({
          id: `${sentence.id}-w${tIdx}-c${cIdx}`,
          char: ch,
          isPunctuation: true,
          wordIndex: -1,
          wordHanzi: ch,
          wordZhuyin: '',
          isLastCharOfWord: false,
        });
        continue;
      }

      const rawSyl = syllables[sylCursor] ?? '';
      sylCursor += 1;
      const parsedSyl = rawSyl ? parseZhuyinSyllable(rawSyl) : undefined;

      // If for any reason a rare char has no Zhuyin, mark as punctuation/auto-skip so user never gets stuck
      const typable = Boolean(parsedSyl && parsedSyl.expectedKeys.length > 0 && parsedSyl.display);

      slots.push({
        id: `${sentence.id}-w${tIdx}-c${cIdx}`,
        char: ch,
        isPunctuation: !typable,
        wordIndex: thisWordIndex,
        wordHanzi: text,
        wordZhuyin: wordZhuyinRaw || (parsedSyl?.display ?? ''),
        wordMeaning,
        isLastCharOfWord: cIdx === lastHanziPos,
        syllable: typable ? parsedSyl : undefined,
      });
    }
  }

  return slots;
}

/** Find the next non-punctuation slot index at or after `fromIndex` (or -1 if sentence complete). */
export function findNextTypableIndex(slots: TypingCharSlot[], fromIndex: number): number {
  for (let i = Math.max(0, fromIndex); i < slots.length; i += 1) {
    if (!slots[i].isPunctuation) return i;
  }
  return -1;
}
