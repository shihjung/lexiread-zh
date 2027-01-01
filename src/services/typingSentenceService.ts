import type {
  AISettings,
  DeduplicatedWord,
  GrammarTarget,
  TypingSentence,
  TypingStruggleItem,
  WordToken,
} from '../types';
import {
  buildThreeTierGrammarPlan,
  buildThreeTierVocabPlan,
  getListProgression,
} from '../utils/progressionWeighting';
import { splitZhuyinIntoSyllables } from '../utils/dachenZhuyin';
import {
  buildTaiwaneseSystemPrompt,
  buildThreeTierPromptSections,
  callLLMJson,
  sanitizeParagraphs,
} from './aiService';

export interface TypingBatchRequest {
  count?: number;
  unknownBudget: number;
  prioritizeReview: boolean;
  knownWords: DeduplicatedWord[];
  allWords?: DeduplicatedWord[];
  reviewWords: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
  allGrammar?: GrammarTarget[];
  priorityVocabLabel?: string;
  priorityVocabWords?: DeduplicatedWord[];
  priorityGrammarLabel?: string;
  priorityGrammarTargets?: GrammarTarget[];
  struggleWords: TypingStruggleItem[];
}

const TYPING_BATCH_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    sentences: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          words: { type: 'ARRAY', items: { type: 'STRING' } },
          english: { type: 'STRING' },
        },
        required: ['words'],
      },
    },
    glossary: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          w: { type: 'STRING' },
          z: { type: 'STRING' },
          p: { type: 'STRING' },
          m: { type: 'STRING' },
          pos: { type: 'STRING' },
        },
        required: ['w', 'z', 'p', 'm'],
      },
    },
  },
  required: ['sentences', 'glossary'],
};

interface OfflineSentenceSeed {
  minBook: number;
  words: [string, string, string][]; // [text, zhuyin, meaning] (empty zhuyin = punct)
  english: string;
}

const OFFLINE_TAIWAN_SENTENCES: OfflineSentenceSeed[] = [
  {
    minBook: 1,
    english: 'Today the weather in Taipei is very nice.',
    words: [
      ['今天', 'ㄐㄧㄣ ㄊㄧㄢ', 'today'],
      ['臺北', 'ㄊㄞˊ ㄅㄟˇ', 'Taipei'],
      ['的', 'ㄉㄜ˙', 'particle'],
      ['天氣', 'ㄊㄧㄢ ㄑㄧˋ', 'weather'],
      ['很', 'ㄏㄣˇ', 'very'],
      ['好', 'ㄏㄠˇ', 'good'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'I take the MRT to school every morning.',
    words: [
      ['我', 'ㄨㄛˇ', 'I'],
      ['每天', 'ㄇㄟˇ ㄊㄧㄢ', 'every day'],
      ['早上', 'ㄗㄠˇ ㄕㄤˋ', 'morning'],
      ['搭', 'ㄉㄚ', 'take'],
      ['捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'MRT'],
      ['去', 'ㄑㄩˋ', 'go'],
      ['學校', 'ㄒㄩㄝˊ ㄒㄧㄠˋ', 'school'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'Do you want to drink bubble milk tea with me?',
    words: [
      ['你', 'ㄋㄧˇ', 'you'],
      ['想', 'ㄒㄧㄤˇ', 'want'],
      ['跟', 'ㄍㄣ', 'with'],
      ['我', 'ㄨㄛˇ', 'me'],
      ['一起', 'ㄧˋ ㄑㄧˇ', 'together'],
      ['喝', 'ㄏㄜ', 'drink'],
      ['珍珠奶茶', 'ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ', 'bubble milk tea'],
      ['嗎', 'ㄇㄚ˙', 'question particle'],
      ['？', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'I bought a bento and fruit at the convenience store.',
    words: [
      ['我', 'ㄨㄛˇ', 'I'],
      ['在', 'ㄗㄞˋ', 'at'],
      ['超商', 'ㄔㄠ ㄕㄤ', 'convenience store'],
      ['買', 'ㄇㄞˇ', 'buy'],
      ['了', 'ㄌㄜ˙', 'particle'],
      ['便當', 'ㄅㄧㄢˋ ㄉㄤ', 'bento'],
      ['和', 'ㄏㄢˋ', 'and'],
      ['水果', 'ㄕㄨㄟˇ ㄍㄨㄛˇ', 'fruit'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'When do you have free time this weekend?',
    words: [
      ['這個', 'ㄓㄜˋ ㄍㄜ˙', 'this'],
      ['週末', 'ㄓㄡ ㄇㄛˋ', 'weekend'],
      ['你', 'ㄋㄧˇ', 'you'],
      ['什麼時候', 'ㄕㄣˊ ㄇㄜ˙ ㄕˊ ㄏㄡˋ', 'when'],
      ['有空', 'ㄧㄡˇ ㄎㄨㄥˋ', 'free time'],
      ['？', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'My friend likes going to the night market at night.',
    words: [
      ['我', 'ㄨㄛˇ', 'my'],
      ['朋友', 'ㄆㄥˊ ㄧㄡˇ', 'friend'],
      ['晚上', 'ㄨㄢˇ ㄕㄤˋ', 'evening'],
      ['很', 'ㄏㄣˇ', 'very'],
      ['喜歡', 'ㄒㄧˇ ㄏㄨㄢ', 'like'],
      ['去', 'ㄑㄩˋ', 'go'],
      ['逛', 'ㄍㄨㄤˋ', 'stroll'],
      ['夜市', 'ㄧㄝˋ ㄕˋ', 'night market'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'The coffee near the library is cheap and delicious.',
    words: [
      ['圖書館', 'ㄊㄨˊ ㄕㄨ ㄍㄨㄢˇ', 'library'],
      ['附近', 'ㄈㄨˋ ㄐㄧㄣˋ', 'nearby'],
      ['的', 'ㄉㄜ˙', 'particle'],
      ['咖啡', 'ㄎㄚ ㄈㄟ', 'coffee'],
      ['便宜', 'ㄆㄧㄢˊ ㄧˊ', 'cheap'],
      ['又', 'ㄧㄡˋ', 'and'],
      ['好喝', 'ㄏㄠˇ ㄏㄜ', 'tasty (drink)'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 1,
    english: 'I practice Chinese typing for ten minutes every day.',
    words: [
      ['我', 'ㄨㄛˇ', 'I'],
      ['每天', 'ㄇㄟˇ ㄊㄧㄢ', 'every day'],
      ['練習', 'ㄌㄧㄢˋ ㄒㄧˊ', 'practice'],
      ['打字', 'ㄉㄚˇ ㄗˋ', 'typing'],
      ['十', 'ㄕˊ', 'ten'],
      ['分鐘', 'ㄈㄣ ㄓㄨㄥ', 'minutes'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 2,
    english: 'Although the cafe is busy, the environment is very comfortable.',
    words: [
      ['雖然', 'ㄙㄨㄟ ㄖㄢˊ', 'although'],
      ['咖啡廳', 'ㄎㄚ ㄈㄟ ㄊㄧㄥ', 'cafe'],
      ['人', 'ㄖㄣˊ', 'people'],
      ['很多', 'ㄏㄣˇ ㄉㄨㄛ', 'many'],
      ['，', '', ''],
      ['但是', 'ㄉㄢˋ ㄕˋ', 'but'],
      ['環境', 'ㄏㄨㄢˊ ㄐㄧㄥˋ', 'environment'],
      ['很', 'ㄏㄣˇ', 'very'],
      ['舒服', 'ㄕㄨ ㄈㄨ˙', 'comfortable'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 2,
    english: 'Please share your travel experience and suggestions with us.',
    words: [
      ['請', 'ㄑㄧㄥˇ', 'please'],
      ['跟', 'ㄍㄣ', 'with'],
      ['我們', 'ㄨㄛˇ ㄇㄣ˙', 'us'],
      ['分享', 'ㄈㄣ ㄒㄧㄤˇ', 'share'],
      ['你', 'ㄋㄧˇ', 'your'],
      ['的', 'ㄉㄜ˙', 'particle'],
      ['旅行', 'ㄌㄩˇ ㄒㄧㄥˊ', 'travel'],
      ['經驗', 'ㄐㄧㄥ ㄧㄢˋ', 'experience'],
      ['和', 'ㄏㄢˋ', 'and'],
      ['建議', 'ㄐㄧㄢˋ ㄧˋ', 'suggestions'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 2,
    english: 'Taking the MRT is faster and more convenient than taking the bus.',
    words: [
      ['搭', 'ㄉㄚ', 'taking'],
      ['捷運', 'ㄐㄧㄝˊ ㄩㄣˋ', 'MRT'],
      ['比', 'ㄅㄧˇ', 'compared to'],
      ['坐', 'ㄗㄨㄛˋ', 'riding'],
      ['公車', 'ㄍㄨㄥ ㄔㄜ', 'bus'],
      ['更快', 'ㄍㄥˋ ㄎㄨㄞˋ', 'faster'],
      ['也', 'ㄧㄝˇ', 'also'],
      ['更', 'ㄍㄥˋ', 'more'],
      ['方便', 'ㄈㄤ ㄅㄧㄢˋ', 'convenient'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 2,
    english: 'I opened the computer screen and organized today’s notes.',
    words: [
      ['我', 'ㄨㄛˇ', 'I'],
      ['打開', 'ㄉㄚˇ ㄎㄞ', 'open'],
      ['電腦', 'ㄉㄧㄢˋ ㄋㄠˇ', 'computer'],
      ['螢幕', 'ㄧㄥˊ ㄇㄨˋ', 'screen'],
      ['，', '', ''],
      ['把', 'ㄅㄚˇ', 'disposal marker'],
      ['今天', 'ㄐㄧㄣ ㄊㄧㄢ', 'today'],
      ['的', 'ㄉㄜ˙', 'particle'],
      ['筆記', 'ㄅㄧˇ ㄐㄧˋ', 'notes'],
      ['整理', 'ㄓㄥˇ ㄌㄧˇ', 'organize'],
      ['好', 'ㄏㄠˇ', 'done'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 2,
    english: 'We decided to discuss this interesting cultural topic tomorrow.',
    words: [
      ['我們', 'ㄨㄛˇ ㄇㄣ˙', 'we'],
      ['決定', 'ㄐㄩㄝˊ ㄉㄧㄥˋ', 'decide'],
      ['明天', 'ㄇㄧㄥˊ ㄊㄧㄢ', 'tomorrow'],
      ['一起', 'ㄧˋ ㄑㄧˇ', 'together'],
      ['討論', 'ㄊㄠˇ ㄌㄨㄣˋ', 'discuss'],
      ['這個', 'ㄓㄜˋ ㄍㄜ˙', 'this'],
      ['有趣', 'ㄧㄡˇ ㄑㄩˋ', 'interesting'],
      ['的', 'ㄉㄜ˙', 'particle'],
      ['文化', 'ㄨㄣˊ ㄏㄨㄚˋ', 'culture'],
      ['。', '', ''],
    ],
  },
  {
    minBook: 2,
    english: 'Developing a daily reading habit helps you improve quickly.',
    words: [
      ['養成', 'ㄧㄤˇ ㄔㄥˊ', 'develop'],
      ['每天', 'ㄇㄟˇ ㄊㄧㄢ', 'daily'],
      ['閱讀', 'ㄩㄝˋ ㄉㄨˊ', 'reading'],
      ['的', 'ㄉㄜ˙', 'particle'],
      ['習慣', 'ㄒㄧˊ ㄍㄨㄢˋ', 'habit'],
      ['，', '', ''],
      ['能', 'ㄋㄥˊ', 'can'],
      ['讓', 'ㄖㄤˋ', 'let'],
      ['中文', 'ㄓㄨㄥ ㄨㄣˊ', 'Chinese'],
      ['進步', 'ㄐㄧㄣˋ ㄅㄨˋ', 'improve'],
      ['很快', 'ㄏㄣˇ ㄎㄨㄞˋ', 'fast'],
      ['。', '', ''],
    ],
  },
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Convert a Dangdai/TOCFL grammar example sentence (which already has 100% character-aligned
 * Taiwan MOE Zhuyin!) into a clean TypingSentence.
 */
function grammarExampleToTypingSentence(
  grammar: GrammarTarget,
  idx: number,
  wordMap?: Map<string, DeduplicatedWord>
): TypingSentence | null {
  const example = grammar.example.trim();
  const zhuyin = (grammar.exampleZhuyin ?? '').trim();
  if (!example || !zhuyin) return null;

  // Keep short/medium single sentences (6–26 Hanzi) ideal for rapid typing
  const hanziMatches = example.match(/[\u3400-\u9fff\uf900-\ufaff]/g);
  if (!hanziMatches || hanziMatches.length < 6 || hanziMatches.length > 26) return null;

  // Strip punctuation from zhuyin string to extract pure ordered syllables
  const rawSyllables = zhuyin
    .replace(/[，。！？、；：「」（）《》『』—…,.!?;:()\-–]/g, ' ')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => /[ㄅ-ㄩㄚ-ㄦ]/.test(s));

  if (rawSyllables.length !== hanziMatches.length) return null;

  // Pair each Hanzi char with its aligned MOE syllable first, then greedily group into whole words
  const isHanzi = (c: string) => /[\u3400-\u9fff\uf900-\ufaff]/.test(c);
  const chars = Array.from(example);
  const charSyllables: (string | null)[] = [];
  let sylIdx = 0;
  for (const ch of chars) {
    if (isHanzi(ch)) {
      charSyllables.push(rawSyllables[sylIdx] ?? '');
      sylIdx += 1;
    } else {
      charSyllables.push(null);
    }
  }

  const tokens: WordToken[] = [];
  let pos = 0;
  while (pos < chars.length) {
    const ch = chars[pos];
    if (!isHanzi(ch)) {
      if (ch.trim()) {
        tokens.push({ text: ch, isPunctuation: true });
      }
      pos += 1;
      continue;
    }

    // Greedy longest-match against known dictionary (4 -> 3 -> 2 chars) for true whole words
    let matchedLen = 1;
    let matchedEntry: DeduplicatedWord | undefined;
    if (wordMap) {
      for (let len = Math.min(4, chars.length - pos); len >= 2; len -= 1) {
        const slice = chars.slice(pos, pos + len);
        if (!slice.every(isHanzi)) continue;
        const candidate = slice.join('');
        const found = wordMap.get(candidate);
        if (found) {
          matchedLen = len;
          matchedEntry = found;
          break;
        }
      }
    }

    const wordText = chars.slice(pos, pos + matchedLen).join('');
    const wordZhuyin = charSyllables
      .slice(pos, pos + matchedLen)
      .filter(Boolean)
      .join(' ');
    const singleEntry = matchedLen === 1 ? wordMap?.get(wordText) : matchedEntry;

    tokens.push({
      text: wordText,
      zhuyin: wordZhuyin,
      pinyin: singleEntry?.pinyin,
      meaning: singleEntry?.meaning,
      isPunctuation: false,
    });
    pos += matchedLen;
  }

  if (tokens.length === 0) return null;
  return {
    id: `ts-gr-${grammar.id}-${Date.now()}-${idx}`,
    tokens,
    english: grammar.exampleEnglish,
    sourceMode: 'demo',
  };
}

/**
 * Build a natural practice sentence weaving in 1–2 Struggle List or Focus words (for Demo Mode).
 */
function buildStrugglePracticeSentence(
  words: { word: string; zhuyin: string; meaning?: string }[],
  idx: number
): TypingSentence {
  const primary = words[0];
  const secondary = words[1];
  const templates: (() => { tokens: WordToken[]; english: string })[] = [
    () => ({
      english: `Today I want to practice typing "${primary.word}"${secondary ? ` and "${secondary.word}"` : ''}.`,
      tokens: [
        { text: '今天', zhuyin: 'ㄐㄧㄣ ㄊㄧㄢ', meaning: 'today' },
        { text: '我', zhuyin: 'ㄨㄛˇ', meaning: 'I' },
        { text: '想', zhuyin: 'ㄒㄧㄤˇ', meaning: 'want to' },
        { text: '多', zhuyin: 'ㄉㄨㄛ', meaning: 'more' },
        { text: '練習', zhuyin: 'ㄌㄧㄢˋ ㄒㄧˊ', meaning: 'practice' },
        { text: primary.word, zhuyin: primary.zhuyin, meaning: primary.meaning },
        ...(secondary
          ? [
              { text: '和', zhuyin: 'ㄏㄢˋ', meaning: 'and' },
              { text: secondary.word, zhuyin: secondary.zhuyin, meaning: secondary.meaning },
            ]
          : []),
        { text: '。', isPunctuation: true },
      ],
    }),
    () => ({
      english: `My friend and I often use "${primary.word}" in Taiwan.`,
      tokens: [
        { text: '我', zhuyin: 'ㄨㄛˇ', meaning: 'I' },
        { text: '跟', zhuyin: 'ㄍㄣ', meaning: 'and' },
        { text: '朋友', zhuyin: 'ㄆㄥˊ ㄧㄡˇ', meaning: 'friend' },
        { text: '在', zhuyin: 'ㄗㄞˋ', meaning: 'in' },
        { text: '臺灣', zhuyin: 'ㄊㄞˊ ㄨㄢ', meaning: 'Taiwan' },
        { text: '常常', zhuyin: 'ㄔㄤˊ ㄔㄤˊ', meaning: 'often' },
        { text: '用到', zhuyin: 'ㄩㄥˋ ㄉㄠˋ', meaning: 'use' },
        { text: primary.word, zhuyin: primary.zhuyin, meaning: primary.meaning },
        { text: '。', isPunctuation: true },
      ],
    }),
    () => ({
      english: `Remembering "${primary.word}"${secondary ? ` and "${secondary.word}"` : ''} makes reading smoother.`,
      tokens: [
        { text: '記住', zhuyin: 'ㄐㄧˋ ㄓㄨˋ', meaning: 'remember' },
        { text: primary.word, zhuyin: primary.zhuyin, meaning: primary.meaning },
        ...(secondary
          ? [
              { text: '跟', zhuyin: 'ㄍㄣ', meaning: 'and' },
              { text: secondary.word, zhuyin: secondary.zhuyin, meaning: secondary.meaning },
            ]
          : []),
        { text: '，', isPunctuation: true },
        { text: '閱讀', zhuyin: 'ㄩㄝˋ ㄉㄨˊ', meaning: 'reading' },
        { text: '會', zhuyin: 'ㄏㄨㄟˋ', meaning: 'will' },
        { text: '更', zhuyin: 'ㄍㄥˋ', meaning: 'more' },
        { text: '順暢', zhuyin: 'ㄕㄨㄣˋ ㄔㄤˋ', meaning: 'smooth' },
        { text: '。', isPunctuation: true },
      ],
    }),
  ];

  const built = templates[idx % templates.length]();
  return {
    id: `ts-struggle-${Date.now()}-${idx}`,
    tokens: built.tokens,
    english: built.english,
    sourceMode: 'demo',
  };
}

/**
 * Offline / Demo Mode batch generator that produces 12–15 rich, level-appropriate Taiwanese
 * Mandarin single sentences using Struggle List drills, active grammar examples, and curated prompts.
 */
export function generateOfflineTypingSentenceBatch(req: TypingBatchRequest): TypingSentence[] {
  const count = req.count ?? 12;
  const results: TypingSentence[] = [];
  const now = Date.now();

  const vocabPlan = buildThreeTierVocabPlan({
    activeWords: req.knownWords,
    allWords: req.allWords,
    activeGrammar: req.activeGrammar,
    reviewWords: req.reviewWords,
    priorityVocabWords: req.priorityVocabWords,
  });

  // 1. Heavily weave Struggle List words into the first several sentences (50% of batch if present)
  const validStruggles = req.struggleWords.filter(
    (s) => s.word.trim() && splitZhuyinIntoSyllables(s.zhuyin).length > 0
  );
  if (validStruggles.length > 0) {
    const shuffledStruggles = shuffleArray(validStruggles);
    const struggleSlots = Math.min(Math.ceil(count * 0.5), Math.max(3, shuffledStruggles.length));
    for (let i = 0; i < struggleSlots; i += 1) {
      const w1 = shuffledStruggles[i % shuffledStruggles.length];
      const w2 =
        shuffledStruggles.length > 1
          ? shuffledStruggles[(i + 1) % shuffledStruggles.length]
          : undefined;
      results.push(
        buildStrugglePracticeSentence(
          w2 && w2.word !== w1.word ? [w1, w2] : [w1],
          i
        )
      );
    }
  }

  // 2. Pull authentic Dangdai/TOCFL example sentences from active (and ceiling-safe) grammar targets
  const wordMap = new Map<string, DeduplicatedWord>();
  for (const w of req.allWords ?? req.knownWords) {
    wordMap.set(w.hanzi, w);
  }
  const maxAllowedScore = vocabPlan.ceiling.stretchUpperScore;
  const candidateGrammar = shuffleArray(
    req.activeGrammar.filter((g) => {
      if (!g.enabled || !g.exampleZhuyin) return false;
      const info = getListProgression(g.listId ?? '', g.sourceId, g.notes);
      return info.isLearnedFromReading || info.score <= maxAllowedScore;
    })
  );

  for (let i = 0; i < candidateGrammar.length && results.length < count - 2; i += 1) {
    const sentence = grammarExampleToTypingSentence(candidateGrammar[i], i, wordMap);
    if (sentence) results.push(sentence);
  }

  // 3. Mix in Priority Focus word drill sentences if set
  if (vocabPlan.focusBoost.length > 0 && results.length < count) {
    const focusSample = shuffleArray(vocabPlan.focusBoost).slice(0, 4);
    for (let i = 0; i < focusSample.length && results.length < count; i += 2) {
      const a = focusSample[i];
      const b = focusSample[i + 1];
      if (a?.zhuyin) {
        results.push(
          buildStrugglePracticeSentence(
            [
              { word: a.hanzi, zhuyin: a.zhuyin, meaning: a.meaning },
              ...(b?.zhuyin ? [{ word: b.hanzi, zhuyin: b.zhuyin, meaning: b.meaning }] : []),
            ],
            i + 1
          )
        );
      }
    }
  }

  // 4. Fill remaining slots with curated everyday Taiwanese Mandarin sentences within level ceiling
  const maxBookAllowed = Math.max(1, vocabPlan.ceiling.maxDangdaiBook || 2);
  const curatedPool = shuffleArray(
    OFFLINE_TAIWAN_SENTENCES.filter((s) => s.minBook <= maxBookAllowed + 1)
  );
  let curatedIdx = 0;
  while (results.length < count && curatedPool.length > 0) {
    const seed = curatedPool[curatedIdx % curatedPool.length];
    curatedIdx += 1;
    results.push({
      id: `ts-demo-${now}-${results.length}`,
      english: seed.english,
      sourceMode: 'demo',
      tokens: seed.words.map(([text, zhuyin, meaning]) =>
        zhuyin
          ? { text, zhuyin, meaning, isPunctuation: false }
          : { text, isPunctuation: true }
      ),
    });
  }

  return shuffleArray(results).slice(0, count);
}

/**
 * Generate a pre-buffered batch of short, single-sentence Taiwanese Mandarin prompts
 * respecting the learner's 3-tier Active/Next-Level/Focus hierarchy AND Struggle List.
 */
export async function generateTypingSentenceBatchWithService(
  req: TypingBatchRequest,
  settings: AISettings
): Promise<TypingSentence[]> {
  const count = req.count ?? 12;

  if (settings.mode === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 260));
    return generateOfflineTypingSentenceBatch(req);
  }

  const localDictWords = req.allWords && req.allWords.length > 0 ? req.allWords : req.knownWords;

  const vocabPlan = buildThreeTierVocabPlan({
    activeWords: req.knownWords,
    allWords: req.allWords,
    activeGrammar: req.activeGrammar,
    reviewWords: req.reviewWords,
    priorityVocabWords: req.priorityVocabWords,
    activeBudget: 240,
    nearTermBudget: 45,
    focusBudget: 70,
  });

  const grammarPlan = buildThreeTierGrammarPlan({
    activeGrammar: req.activeGrammar,
    allGrammar: req.allGrammar,
    priorityGrammarTargets: req.priorityGrammarTargets,
    ceiling: vocabPlan.ceiling,
    activeBudget: 32,
    nearTermBudget: 10,
    focusBudget: 16,
  });

  const tierSections = buildThreeTierPromptSections(vocabPlan, grammarPlan, {
    unknownBudget: req.unknownBudget,
    prioritizeReview: req.prioritizeReview,
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
  });

  const struggleListWords = req.struggleWords.map((s) => s.word).slice(0, 25);

  const user = [
    `Generate a batch of ${count} SHORT, SINGLE-SENTENCE Taiwanese Mandarin typing prompts for a timed Zhuyin typing game.`,
    '',
    '=== SENTENCE FORMAT REQUIREMENTS ===',
    `- Return EXACTLY ${count} distinct, natural, everyday Taiwanese Mandarin single sentences.`,
    '- Keep each sentence short and punchy: roughly 8 to 20 Traditional Chinese Hanzi characters per sentence (1 sentence only, never multi-sentence paragraphs).',
    '- Vary topics across everyday Taiwan life (food, MRT/commuting, cafes, friends, weather, school/work, hobbies, tech) so the batch feels lively and non-repetitive.',
    '- Segment each sentence into whole-word Traditional Chinese strings in `words` with punctuation separated (e.g., ["今天", "早上", "我", "搭", "捷運", "去", "學校", "。"]).',
    '- In `glossary`, define each unique Chinese word used across the batch ONCE with accurate Taiwan MOE Zhuyin ("z"), tone-marked Pinyin ("p"), concise English meaning ("m"), and POS ("pos").',
    ...(struggleListWords.length > 0
      ? [
          '',
          `=== HIGHEST PRIORITY: STRUGGLE LIST DRILL (${struggleListWords.length} words) ===`,
          `The learner recently skipped or struggled to type these words in Zhuyin: [${struggleListWords.join('、')}].`,
          'Intentionally weave these Struggle List words naturally into AT LEAST HALF of the sentences in this batch so the learner gets repeated practice to reach 5-in-a-row mastery!',
        ]
      : []),
    '',
    ...tierSections,
    '',
    'Return ONLY a single valid JSON object matching this exact schema:',
    '{',
    '  "sentences": [',
    '    {',
    '      "words": ["今天", "臺北", "的", "天氣", "很", "不錯", "。"],',
    '      "english": "The weather in Taipei is very nice today."',
    '    }',
    '  ],',
    '  "glossary": [',
    '    { "w": "臺北", "z": "ㄊㄞˊ ㄅㄟˇ", "p": "Táiběi", "m": "Taipei", "pos": "Noun" }',
    '  ]',
    '}',
  ].join('\n');

  const parsed = await callLLMJson(
    settings,
    { system: buildTaiwaneseSystemPrompt(), user },
    {
      schema: TYPING_BATCH_RESPONSE_SCHEMA,
      maxOutputTokens: 12288,
      maxRetries: 2,
      temperature: 0.55,
      validate: (p) => {
        if (!Array.isArray(p.sentences) || p.sentences.length === 0) {
          return 'Response missing non-empty "sentences" array.';
        }
        return null;
      },
    }
  );

  const rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];
  const hydratedParagraphs = sanitizeParagraphs(rawSentences, parsed.glossary, localDictWords);
  const now = Date.now();

  const sentences: TypingSentence[] = hydratedParagraphs
    .map((para, idx) => {
      const rawObj = rawSentences[idx] as Record<string, unknown> | undefined;
      return {
        id: `ts-ai-${now}-${idx}`,
        tokens: para.tokens,
        english: typeof rawObj?.english === 'string' ? rawObj.english.trim() : undefined,
        sourceMode: 'ai' as const,
      };
    })
    .filter((s) => s.tokens.some((t) => !t.isPunctuation));

  if (sentences.length === 0) {
    return generateOfflineTypingSentenceBatch(req);
  }

  return sentences;
}
