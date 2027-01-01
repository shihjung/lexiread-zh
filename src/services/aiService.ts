import type {
  AdaptedTextItem,
  AISettings,
  ContentType,
  DeduplicatedWord,
  EnrichedGrammarDraft,
  EnrichedWordDraft,
  GrammarTarget,
  ReadingParagraph,
  StoryItem,
  StoryLength,
  WordToken,
} from '../types';
import {
  buildThreeTierGrammarPlan,
  buildThreeTierVocabPlan,
  type ThreeTierGrammarPlan,
  type ThreeTierVocabPlan,
} from '../utils/progressionWeighting';
import { generateDemoAdaptation, generateDemoStory } from './demoContent';
import { enrichGrammarInDemoMode, enrichWordsInDemoMode } from './demoDictionary';

export interface StoryGenerationRequest {
  contentType: ContentType;
  length: StoryLength;
  topic?: string;
  unknownBudget: number;
  prioritizeReview: boolean;
  knownWords: DeduplicatedWord[];
  /** Full library of words (active + disabled) used strictly to build Tier 2 near-term next-level i+1 pool */
  allWords?: DeduplicatedWord[];
  reviewWords: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
  /** Full grammar catalog (active + disabled) used strictly to build Tier 2 near-term next-level i+1 grammar */
  allGrammar?: GrammarTarget[];
  priorityVocabLabel?: string;
  priorityVocabWords?: DeduplicatedWord[];
  priorityGrammarLabel?: string;
  priorityGrammarTargets?: GrammarTarget[];
}

export interface TextAdaptationRequest {
  sourceText: string;
  mode: 'full' | 'summary';
  knownWordEmphasis: number;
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
}

const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  story: 'Short Story (短篇故事)',
  dialogue: 'Natural Taiwanese Dialogue (生活對話 with speaker labels)',
  essay: 'Mini-Essay (微型散文)',
  journal: 'Journal Entry (日記隨筆)',
};

// ---- Strict Gemini Structured Output Schemas (OpenAPI 3.0 subset) ----

const WORD_TOKEN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    text: { type: 'STRING' },
    zhuyin: { type: 'STRING' },
    pinyin: { type: 'STRING' },
    meaning: { type: 'STRING' },
    pos: { type: 'STRING' },
    isPunctuation: { type: 'BOOLEAN' },
  },
  required: ['text'],
};

const PARAGRAPH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    speaker: { type: 'STRING' },
    tokens: {
      type: 'ARRAY',
      items: WORD_TOKEN_SCHEMA,
    },
  },
  required: ['tokens'],
};

const STORY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    titleZhuyin: { type: 'STRING' },
    englishSummary: { type: 'STRING' },
    grammarUsed: { type: 'ARRAY', items: { type: 'STRING' } },
    reviewWordsIncluded: { type: 'ARRAY', items: { type: 'STRING' } },
    priorityWordsIncluded: { type: 'ARRAY', items: { type: 'STRING' } },
    paragraphs: { type: 'ARRAY', items: PARAGRAPH_SCHEMA },
  },
  required: ['title', 'englishSummary', 'paragraphs'],
};

const CONTINUATION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    paragraphs: { type: 'ARRAY', items: PARAGRAPH_SCHEMA },
    englishSummary: { type: 'STRING' },
    grammarUsed: { type: 'ARRAY', items: { type: 'STRING' } },
    reviewWordsIncluded: { type: 'ARRAY', items: { type: 'STRING' } },
    priorityWordsIncluded: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['paragraphs'],
};

const ADAPTATION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    englishSummary: { type: 'STRING' },
    grammarUsed: { type: 'ARRAY', items: { type: 'STRING' } },
    adaptations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          original: { type: 'STRING' },
          adapted: { type: 'STRING' },
          zhuyin: { type: 'STRING' },
          pinyin: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['original', 'adapted', 'reason'],
      },
    },
    paragraphs: { type: 'ARRAY', items: PARAGRAPH_SCHEMA },
  },
  required: ['title', 'englishSummary', 'paragraphs'],
};

const WORD_ENRICH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    entries: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          hanzi: { type: 'STRING' },
          zhuyin: { type: 'STRING' },
          pinyin: { type: 'STRING' },
          meaning: { type: 'STRING' },
          pos: { type: 'STRING' },
          notes: { type: 'STRING' },
        },
        required: ['hanzi', 'zhuyin', 'pinyin', 'meaning'],
      },
    },
  },
  required: ['entries'],
};

const GRAMMAR_ENRICH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    grammar: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          pattern: { type: 'STRING' },
          title: { type: 'STRING' },
          notes: { type: 'STRING' },
          example: { type: 'STRING' },
          exampleZhuyin: { type: 'STRING' },
          exampleEnglish: { type: 'STRING' },
          matchHints: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['pattern', 'title', 'notes', 'example'],
      },
    },
  },
  required: ['grammar'],
};

/**
 * Core Taiwanese Mandarin system prompt shared by Story Generation & Graded Adaptation.
 */
export function buildTaiwaneseSystemPrompt(): string {
  return [
    'You are an expert Taiwanese Mandarin (臺灣華語 / 國語) graded-reader author and linguist.',
    'STRICT REQUIREMENTS (NON-NEGOTIABLE):',
    '1. TRADITIONAL CHINESE ONLY: Output 100% Traditional Chinese characters (繁體字 / 正體字). NEVER output any Simplified Chinese character.',
    '2. TAIWANESE MANDARIN STANDARD: Use authentic Taiwanese Mandarin vocabulary, idioms, and natural phrasing — NOT Mainland Chinese equivalents. Examples: use 捷運 (not 地鐵), 便當 (not 盒飯), 螢幕 (not 屏幕), 軟體 (not 軟件), 部落格 (not 博客), 網路 (not 網絡), 公車 (not 公交車), 超商 (not 便利店), 計程車 (not 出租車), 影片 (not 視頻), 什麼時候 (not 啥時候), 垃圾 (ㄌㄜˋ ㄙㄜˋ), 和 (ㄏㄢˋ).',
    '3. WHOLE-WORD TOKENIZATION: Return structured JSON where every paragraph is an array of WHOLE-WORD tokens (e.g., {"text":"捷運",...}, {"text":"什麼時候",...}, {"text":"珍珠奶茶",...}). NEVER split multi-character words into isolated single characters. Punctuation marks should be separate tokens with "isPunctuation": true.',
    '4. ZHUYIN PRIMARY: Every non-punctuation Chinese word token MUST include accurate Taiwanese MOE Zhuyin / Bopomofo (注音符號, space-separated per syllable, e.g., "ㄐㄧㄝˊ ㄩㄣˋ") as the primary phonetic field, alongside Hanyu Pinyin ("jiéyùn"), concise English meaning, and part of speech (pos).',
    '5. THREE-TIER VOCABULARY & STRICT LEVEL CEILING: Build the passage primarily from TIER 1 (Active Pool, strongly weighted toward the learner\'s newest/highest active lessons) plus basic particles/pronouns. Keep any unfamiliar i+1 words strictly within TIER 2 (the immediate next level/lessons) and NEVER jump ahead to advanced books or literary registers above the stated level ceiling. Apply an extra frequency boost to TIER 3 (Vocab Focus / Grammar Focus) and active Review/Hard words wherever they fit naturally.',
    '6. NATURAL IDIOMATIC PHRASING WITHIN LEVEL CEILING: Always write smooth, natural, idiomatic Taiwanese Mandarin appropriate to the learner\'s active + immediate next level. Never write robotic or awkward sentences, and never jump to advanced literary idioms/chengyu or formal discourse far above the learner\'s selected books.',
    '7. OUTPUT FORMAT: Respond with a single complete, valid JSON object ONLY (no markdown code fences, no explanations, no commentary).',
  ].join('\n');
}

export function resolveStoryTargetChars(length: StoryLength): number {
  if (length === 'short') return 150;
  if (length === 'medium') return 300;
  return Math.max(100, Math.min(1000, Math.round(length)));
}

export function getStoryLengthTier(chars: number): string {
  if (chars <= 150) return 'Micro';
  if (chars <= 250) return 'Short';
  if (chars <= 450) return 'Medium';
  if (chars <= 700) return 'Long';
  return 'Extended';
}

export function formatStoryLengthLabel(length: StoryLength): string {
  const chars = resolveStoryTargetChars(length);
  return `~${chars} chars · ${getStoryLengthTier(chars)}`;
}

/**
 * Count ONLY Chinese Hanzi characters inside paragraphs[].tokens[].text
 * (excluding punctuation, spaces, JSON keys, Zhuyin, Pinyin, and English glosses).
 */
export function countHanziInParagraphs(paragraphs: ReadingParagraph[]): number {
  let total = 0;
  for (const para of paragraphs) {
    for (const tk of para.tokens) {
      if (tk.isPunctuation) continue;
      const matches = tk.text.match(/[\u3400-\u9fff\uf900-\ufaff]/g);
      if (matches) total += matches.length;
    }
  }
  return total;
}

export function computeLengthPlan(targetChars: number): {
  targetChars: number;
  minAcceptable: number;
  maxAcceptable: number;
  paragraphCount: number;
  charsPerParagraph: number;
} {
  const clamped = Math.max(100, Math.min(1000, Math.round(targetChars)));
  const minAcceptable = Math.round(clamped * 0.8);
  const maxAcceptable = Math.round(clamped * 1.2);

  let paragraphCount: number;
  if (clamped <= 150) paragraphCount = 2;
  else if (clamped <= 250) paragraphCount = 3;
  else if (clamped <= 350) paragraphCount = 3;
  else if (clamped <= 500) paragraphCount = 4;
  else if (clamped <= 650) paragraphCount = 5;
  else if (clamped <= 850) paragraphCount = 6;
  else paragraphCount = 7;

  const charsPerParagraph = Math.round(clamped / paragraphCount);
  return {
    targetChars: clamped,
    minAcceptable,
    maxAcceptable,
    paragraphCount,
    charsPerParagraph,
  };
}

function buildThreeTierPromptSections(
  vocabPlan: ThreeTierVocabPlan,
  grammarPlan: ThreeTierGrammarPlan,
  options: {
    unknownBudget: number;
    prioritizeReview: boolean;
    priorityVocabLabel?: string;
    priorityGrammarLabel?: string;
    isAdaptation?: boolean;
  }
): string[] {
  const { primaryActive, nearTermStretch, focusBoost, scopedReviewWords, ceiling } = vocabPlan;
  const {
    primaryActive: primaryGrammar,
    nearTermStretch: nearTermGrammar,
    focusBoost: focusGrammar,
  } = grammarPlan;

  const advancedKnown = primaryActive.advancedWords.map((w) => w.hanzi);
  const supportingKnown = primaryActive.supportingWords.map((w) => w.hanzi);
  const nearTermWords = nearTermStretch.map((w) => w.hanzi);
  const focusWords = focusBoost.map((w) => w.hanzi);

  const hardWords = scopedReviewWords.filter((w) => w.status === 'hard').map((w) => w.hanzi);
  const reviewWords = scopedReviewWords.filter((w) => w.status === 'review').map((w) => w.hanzi);

  const advancedGram = primaryGrammar.advancedGrammar.map((g) => `${g.pattern} (${g.title})`);
  const supportingGram = primaryGrammar.supportingGrammar.map((g) => `${g.pattern} (${g.title})`);
  const nearTermGram = nearTermGrammar.map((g) => `${g.pattern} (${g.title})`);
  const focusGram = focusGrammar.map((g) => `${g.pattern} (${g.title})`);

  const lines: string[] = [
    `- Active Learner Level: ${ceiling.proficiencyLabel}`,
    `- ${ceiling.ceilingWarning}`,
    '',
    '=== TIER 1: PRIMARY ACTIVE POOL (MAIN SOURCE — ~' +
      `${Math.max(75, 100 - options.unknownBudget)}% of passage) ===`,
    options.isAdaptation
      ? 'Use these currently active words and grammar (plus basic foundational pronouns/particles) as the main basis of your adapted translation, keeping phrasing natural and idiomatic:'
      : 'Build the passage primarily from these currently active words and grammar (plus basic foundational pronouns/particles), maximizing natural frequency of the newest active lessons:',
  ];

  if (advancedKnown.length > 0 && supportingKnown.length > 0) {
    lines.push(
      `  • Active Vocabulary — Highest/Newest Priority (${advancedKnown.length} from ${primaryActive.advancedTierLabel || 'top active level'}): [${advancedKnown.join('、')}]`
    );
    lines.push(
      `  • Active Vocabulary — Supporting Earlier Lessons (${supportingKnown.length} from ${primaryActive.supportingTierLabel || 'earlier active levels'}): [${supportingKnown.join('、')}]`
    );
  } else {
    const allActive = [...advancedKnown, ...supportingKnown];
    lines.push(
      `  • Active Vocabulary (${allActive.length} words): [${allActive.join('、') || 'basic beginner vocabulary'}]`
    );
  }

  if (advancedGram.length > 0 && supportingGram.length > 0) {
    lines.push(
      `  • Active Grammar — Highest/Newest Priority (${advancedGram.length} from ${primaryGrammar.advancedTierLabel || 'top active level'}): ${advancedGram.join('；')}`
    );
    lines.push(
      `  • Active Grammar — Supporting Earlier Lessons (${supportingGram.length} from ${primaryGrammar.supportingTierLabel || 'earlier active levels'}): ${supportingGram.join('；')}`
    );
  } else if (advancedGram.length + supportingGram.length > 0) {
    const allGram = [...advancedGram, ...supportingGram];
    lines.push(`  • Active Grammar (${allGram.length} patterns): ${allGram.join('；')}`);
  } else {
    lines.push('  • Active Grammar: Use simple, natural everyday Taiwanese sentence structures matching the active level.');
  }

  lines.push(
    '',
    `=== TIER 2: NEAR-TERM NEXT-LEVEL i+1 BUDGET (~${options.unknownBudget}% stretch — STRICTLY ${ceiling.nearTermLabel}) ===`,
    `When introducing unfamiliar words or structures beyond Tier 1 so the text stays natural and hits ~${options.unknownBudget}% i+1 growth, draw ONLY from the immediate next level (${ceiling.nearTermLabel}) and NEVER jump ahead to higher books or advanced literary prose:`
  );

  if (nearTermWords.length > 0) {
    lines.push(
      `  • Allowed Near-Term Next-Level Vocabulary (${nearTermWords.length} from ${ceiling.nearTermLabel}): [${nearTermWords.join('、')}]`
    );
  } else {
    lines.push(
      `  • Allowed Near-Term Vocabulary: Keep any new words strictly at ${ceiling.nearTermLabel} difficulty.`
    );
  }

  if (nearTermGram.length > 0) {
    lines.push(
      `  • Allowed Near-Term Next-Level Grammar (${nearTermGram.length} from ${ceiling.nearTermLabel}): ${nearTermGram.join('；')}`
    );
  }

  lines.push(
    '',
    '=== TIER 3: SEPARATE FOCUS BOOST & REVIEW QUEUE (EXTRA FREQUENCY BOOST) ==='
  );

  if (focusWords.length > 0) {
    lines.push(
      `  • VOCABULARY FOCUS BOOST ("${options.priorityVocabLabel}", ${focusWords.length} words): Apply an extra frequency boost to weave several of these specifically selected focus words prominently and naturally into the passage: [${focusWords.join('、')}]`
    );
  } else {
    lines.push('  • Vocabulary Focus Boost: None pinned (auto-favor the newest active lessons in Tier 1).');
  }

  if (focusGram.length > 0) {
    lines.push(
      `  • GRAMMAR FOCUS BOOST ("${options.priorityGrammarLabel}", ${focusGram.length} patterns): Apply an extra frequency boost to naturally showcase these selected grammar patterns: ${focusGram.join('；')}`
    );
  } else {
    lines.push('  • Grammar Focus Boost: None pinned (auto-favor the newest active grammar in Tier 1).');
  }

  if (options.prioritizeReview && (hardWords.length > 0 || reviewWords.length > 0)) {
    lines.push(
      `  • REVIEW & HARD QUEUE BOOST (ceiling-scoped): Where natural, weave in Hard words: [${hardWords.join('、') || 'none'}] and Review words: [${reviewWords.join('、') || 'none'}].`
    );
  } else if (!options.prioritizeReview) {
    lines.push('  • Review & Hard Queue Boost: Disabled.');
  }

  return lines;
}

export function buildStoryPrompt(
  req: StoryGenerationRequest,
  precomputed?: { vocabPlan: ThreeTierVocabPlan; grammarPlan: ThreeTierGrammarPlan }
): { system: string; user: string } {
  const vocabPlan =
    precomputed?.vocabPlan ??
    buildThreeTierVocabPlan({
      activeWords: req.knownWords,
      allWords: req.allWords,
      activeGrammar: req.activeGrammar,
      reviewWords: req.reviewWords,
      priorityVocabWords: req.priorityVocabWords,
    });

  const grammarPlan =
    precomputed?.grammarPlan ??
    buildThreeTierGrammarPlan({
      activeGrammar: req.activeGrammar,
      allGrammar: req.allGrammar,
      priorityGrammarTargets: req.priorityGrammarTargets,
      ceiling: vocabPlan.ceiling,
    });

  const plan = computeLengthPlan(resolveStoryTargetChars(req.length));
  const tierSections = buildThreeTierPromptSections(vocabPlan, grammarPlan, {
    unknownBudget: req.unknownBudget,
    prioritizeReview: req.prioritizeReview,
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
  });

  const user = [
    'Create an engaging Taiwanese Mandarin reading passage that sounds completely natural while respecting the learner\'s active level ceiling and exact Chinese character length target.',
    `- Content Type: ${CONTENT_TYPE_LABELS[req.contentType]}`,
    req.topic?.trim() ? `- Topic / Tone: ${req.topic.trim()}` : '- Topic / Tone: Authentic everyday life in Taiwan',
    '',
    '=== CRITICAL LENGTH REQUIREMENT (HANZI CHARACTERS ONLY) ===',
    `- Target Chinese Character Count: Write approximately ${plan.targetChars} Traditional Chinese Hanzi characters (acceptable range: ${plan.minAcceptable}–${plan.maxAcceptable} Hanzi).`,
    '- COUNTING RULE: Count ONLY Chinese characters (漢字) inside paragraphs[].tokens[].text. Do NOT count punctuation (，。！？), spaces, JSON keys, Zhuyin, Pinyin, or English glosses toward the character target. Even though the JSON payload is long, the Chinese text itself MUST reach the target Hanzi count.',
    `- PARAGRAPH STRUCTURE: Write ${plan.paragraphCount} well-developed paragraphs, with roughly ${plan.charsPerParagraph} Chinese characters per paragraph (minimum ${Math.max(40, Math.round(plan.minAcceptable / plan.paragraphCount))} Hanzi per paragraph). Do NOT wrap up early.`,
    '',
    ...tierSections,
    '',
    'Return ONLY a single valid JSON object matching this exact schema:',
    '{',
    '  "title": "Traditional Chinese title",',
    '  "titleZhuyin": "Zhuyin for title",',
    '  "englishSummary": "2-3 sentence English summary/translation",',
    '  "grammarUsed": ["pattern name"],',
    '  "reviewWordsIncluded": ["word1", "word2"],',
    '  "priorityWordsIncluded": ["word1", "word2"],',
    '  "paragraphs": [',
    '    {',
    '      "speaker": "optional speaker name for dialogue only",',
    '      "tokens": [',
    '        { "text": "捷運", "zhuyin": "ㄐㄧㄝˊ ㄩㄣˋ", "pinyin": "jiéyùn", "meaning": "MRT / metro (Taiwan)", "pos": "Noun" },',
    '        { "text": "。", "isPunctuation": true }',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  return { system: buildTaiwaneseSystemPrompt(), user };
}

function buildStoryContinuationPrompt(
  req: StoryGenerationRequest,
  existingTitle: string,
  existingParagraphs: ReadingParagraph[],
  currentHanzi: number,
  remainingHanzi: number,
  vocabPlan: ThreeTierVocabPlan,
  grammarPlan: ThreeTierGrammarPlan
): { system: string; user: string } {
  const existingText = existingParagraphs
    .map((p) => `${p.speaker ? `${p.speaker}：` : ''}${p.tokens.map((t) => t.text).join('')}`)
    .join('\n');

  const extraParagraphCount = Math.max(1, Math.min(4, Math.ceil(remainingHanzi / 110)));
  const charsPerExtraPara = Math.round(remainingHanzi / extraParagraphCount);
  const minExtra = Math.round(remainingHanzi * 0.85);

  const tierSections = buildThreeTierPromptSections(vocabPlan, grammarPlan, {
    unknownBudget: req.unknownBudget,
    prioritizeReview: req.prioritizeReview,
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
  });

  const user = [
    `Continue and naturally expand the Taiwanese Mandarin ${CONTENT_TYPE_LABELS[req.contentType]} below so the combined passage reaches the target length.`,
    `- Title: ${existingTitle}`,
    req.topic?.trim() ? `- Topic / Tone: ${req.topic.trim()}` : '- Topic / Tone: Authentic everyday life in Taiwan',
    '',
    'EXISTING PASSAGE WRITTEN SO FAR (DO NOT REPEAT THESE PARAGRAPHS — OUTPUT ONLY NEW CONTINUATION PARAGRAPHS):',
    '"""',
    existingText,
    '"""',
    '',
    '=== CRITICAL CONTINUATION LENGTH REQUIREMENT ===',
    `- The passage so far only has ${currentHanzi} Chinese Hanzi characters, which is shorter than the target.`,
    `- Write ${extraParagraphCount} NEW seamless continuation paragraph(s) adding AT LEAST ${minExtra} and ideally ~${remainingHanzi} NEW Traditional Chinese Hanzi characters (~${charsPerExtraPara} Hanzi per new paragraph).`,
    '- Count ONLY Chinese Hanzi characters inside paragraphs[].tokens[].text (exclude punctuation, JSON keys, Zhuyin, Pinyin, and English).',
    '- Maintain the exact same characters, voice, speaker format (if dialogue), and natural ending.',
    '',
    ...tierSections,
    '',
    'Return ONLY a single valid JSON object with the NEW continuation paragraphs and an updated English summary of the full passage:',
    '{',
    '  "paragraphs": [',
    '    {',
    '      "speaker": "optional speaker name for dialogue only",',
    '      "tokens": [',
    '        { "text": "捷運", "zhuyin": "ㄐㄧㄝˊ ㄩㄣˋ", "pinyin": "jiéyùn", "meaning": "MRT / metro (Taiwan)", "pos": "Noun" },',
    '        { "text": "。", "isPunctuation": true }',
    '      ]',
    '    }',
    '  ],',
    '  "englishSummary": "Updated 2-3 sentence English summary covering the entire passage including the continuation",',
    '  "grammarUsed": ["pattern name"],',
    '  "reviewWordsIncluded": ["word1"],',
    '  "priorityWordsIncluded": ["word1"]',
    '}',
  ].join('\n');

  return { system: buildTaiwaneseSystemPrompt(), user };
}

export function buildAdaptationPrompt(req: TextAdaptationRequest): { system: string; user: string } {
  const vocabPlan = buildThreeTierVocabPlan({
    activeWords: req.knownWords,
    allWords: req.allWords,
    activeGrammar: req.activeGrammar,
    reviewWords: req.reviewWords,
    priorityVocabWords: req.priorityVocabWords,
  });

  const grammarPlan = buildThreeTierGrammarPlan({
    activeGrammar: req.activeGrammar,
    allGrammar: req.allGrammar,
    priorityGrammarTargets: req.priorityGrammarTargets,
    ceiling: vocabPlan.ceiling,
  });

  const unknownBudget = Math.max(5, Math.min(30, 100 - req.knownWordEmphasis));
  const tierSections = buildThreeTierPromptSections(vocabPlan, grammarPlan, {
    unknownBudget,
    prioritizeReview: req.prioritizeReview,
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
    isAdaptation: true,
  });

  const user = [
    'Translate and/or adapt the source text below into natural, idiomatic Traditional Chinese (Taiwanese Mandarin / 臺灣華語) calibrated strictly to the learner\'s active level and immediate next-level ceiling.',
    `- Mode: ${req.mode === 'summary' ? 'Key Points Summary (concise 1–2 paragraphs capturing main ideas)' : 'Full Adapted Translation (preserve key details in clear, natural Taiwanese Mandarin)'}`,
    `- Comprehensibility Target: Aim for ~${req.knownWordEmphasis}% comprehension using Tier 1 Active vocabulary & grammar while staying faithful and natural.`,
    '',
    ...tierSections,
    '',
    '- If the input is Simplified Chinese or Mainland Mandarin, convert to Traditional Chinese and localize vocabulary to Taiwanese Mandarin (e.g., 地鐵→捷運, 盒飯→便當, 屏幕→螢幕, 軟件→軟體, 博客→部落格).',
    '',
    'SOURCE TEXT:',
    '"""',
    req.sourceText.trim(),
    '"""',
    '',
    'Return ONLY a single valid JSON object matching this exact schema:',
    '{',
    '  "title": "Traditional Chinese title",',
    '  "englishSummary": "Brief English summary of the adapted passage",',
    '  "grammarUsed": ["pattern name"],',
    '  "adaptations": [',
    '    { "original": "source term or phrase", "adapted": "臺灣華語詞彙", "zhuyin": "ㄓㄨˋ ㄧㄣ", "pinyin": "zhùyīn", "reason": "Clear English explanation of why introduced or localized" }',
    '  ],',
    '  "paragraphs": [',
    '    {',
    '      "tokens": [',
    '        { "text": "詞彙", "zhuyin": "ㄘˊ ㄏㄨㄟˋ", "pinyin": "cíhuì", "meaning": "vocabulary", "pos": "Noun" },',
    '        { "text": "。", "isPunctuation": true }',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  return { system: buildTaiwaneseSystemPrompt(), user };
}

/**
 * Escape raw control characters (\n, \r, \t) occurring inside double-quoted JSON strings
 * without disturbing valid structural whitespace outside strings.
 */
function sanitizeControlCharsInJsonStrings(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') {
        out += '\\r';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      const code = ch.charCodeAt(0);
      if (code < 0x20) {
        continue;
      }
    }
    out += ch;
  }

  return out;
}

/**
 * Hardened JSON object extractor with fence stripping, plain-text refusal detection,
 * trailing-comma cleanup, and control-character escaping.
 */
export function extractJsonObject(raw: string): Record<string, unknown> {
  const withoutBom = raw.replace(/^\uFEFF/, '').trim();
  if (!withoutBom) {
    throw new Error('The AI returned an empty response. Please try again.');
  }

  // Strip fenced markdown blocks (handles ```json ... ``` even with brief prose before/after)
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(withoutBom);
  const candidate = (fenceMatch ? fenceMatch[1] : withoutBom)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');

  if (firstBrace < 0) {
    // Plain-text refusal, safety message, or clarification instead of JSON
    const snippet = candidate.replace(/\s+/g, ' ').slice(0, 160);
    throw new Error(
      `The AI responded with plain text instead of structured JSON: "${snippet}"`
    );
  }

  if (lastBrace <= firstBrace) {
    throw new Error(
      'The AI response was truncated before closing its JSON object. Please try again.'
    );
  }

  const jsonSlice = candidate.slice(firstBrace, lastBrace + 1);

  try {
    const parsed = JSON.parse(jsonSlice);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('AI response JSON root was not an object.');
    }
    return parsed as Record<string, unknown>;
  } catch (firstErr) {
    // Second pass: sanitize common LLM JSON glitches (raw newlines inside strings, trailing commas)
    const sanitized = sanitizeControlCharsInJsonStrings(jsonSlice).replace(/,(\s*[}\]])/g, '$1');
    try {
      const parsed = JSON.parse(sanitized);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('AI response JSON root was not an object.');
      }
      return parsed as Record<string, unknown>;
    } catch {
      const reason = firstErr instanceof Error ? firstErr.message : 'Malformed JSON';
      throw new Error(`Could not parse JSON from AI response (${reason}).`);
    }
  }
}

function sanitizeParagraphs(raw: unknown): ReadingParagraph[] {
  if (!Array.isArray(raw)) return [];
  const result: ReadingParagraph[] = [];
  for (const para of raw) {
    if (!para || typeof para !== 'object') continue;
    const pObj = para as { speaker?: unknown; tokens?: unknown };
    if (!Array.isArray(pObj.tokens)) continue;
    const tokens: WordToken[] = [];
    for (const tk of pObj.tokens) {
      if (!tk || typeof tk !== 'object') continue;
      const t = tk as Record<string, unknown>;
      const text = typeof t.text === 'string' ? t.text : '';
      if (!text) continue;
      const isPunct = Boolean(t.isPunctuation) || /^[，。！？、；：「」（）《》—…\s,.!?;:'"()]+$/.test(text);
      tokens.push({
        text,
        zhuyin: isPunct ? undefined : typeof t.zhuyin === 'string' ? t.zhuyin : '',
        pinyin: isPunct ? undefined : typeof t.pinyin === 'string' ? t.pinyin : '',
        meaning: isPunct ? undefined : typeof t.meaning === 'string' ? t.meaning : '',
        pos: isPunct ? undefined : typeof t.pos === 'string' ? t.pos : undefined,
        isPunctuation: isPunct,
      });
    }
    if (tokens.length > 0) {
      result.push({
        speaker: typeof pObj.speaker === 'string' && pObj.speaker.trim() ? pObj.speaker.trim() : undefined,
        tokens,
      });
    }
  }
  return result;
}

interface LLMCallOptions {
  schema?: Record<string, unknown>;
  maxOutputTokens?: number;
  maxRetries?: number;
  temperature?: number;
  validate?: (parsed: Record<string, unknown>) => string | null;
}

interface RawLLMCallResult {
  text: string;
  truncated: boolean;
  refusalReason?: string;
}

async function fetchGeminiOnce(
  settings: AISettings,
  prompt: { system: string; user: string },
  options: {
    schema?: Record<string, unknown>;
    maxOutputTokens: number;
    temperature: number;
  }
): Promise<RawLLMCallResult> {
  const model = settings.model.trim() || 'gemini-2.5-flash';
  const url =
    settings.endpoint.trim() ||
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const makeRequest = (includeSchema: boolean) => {
    const generationConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
      temperature: options.temperature,
      maxOutputTokens: options.maxOutputTokens,
    };
    if (includeSchema && options.schema) {
      generationConfig.responseSchema = options.schema;
    }

    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': settings.apiKey.trim(),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig,
      }),
    });
  };

  let response = await makeRequest(Boolean(options.schema));

  // If a custom proxy or legacy Gemini model rejects responseSchema with 400, fall back to responseMimeType only
  if (!response.ok && response.status === 400 && options.schema) {
    const errText = await response.text().catch(() => '');
    if (/schema|responseSchema|unknown name/i.test(errText)) {
      response = await makeRequest(false);
    } else {
      throw new Error(`Gemini API request failed (${response.status}): ${errText.slice(0, 200)}`);
    }
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API request failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    promptFeedback?: { blockReason?: string };
    candidates?: {
      finishReason?: string;
      content?: { parts?: { text?: string; thought?: boolean }[] };
    }[];
  };

  if (data.promptFeedback?.blockReason) {
    return {
      text: '',
      truncated: false,
      refusalReason: `Gemini blocked this request (${data.promptFeedback.blockReason}). Try rephrasing your topic or input text.`,
    };
  }

  const candidate = data.candidates?.[0];
  const finishReason = candidate?.finishReason;
  if (finishReason && ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST'].includes(finishReason)) {
    return {
      text: '',
      truncated: false,
      refusalReason: `Gemini stopped generation due to content policy (${finishReason}). Try adjusting the topic.`,
    };
  }

  const parts = candidate?.content?.parts ?? [];
  // Filter out Gemini 2.5 thinking parts (`thought: true`) so only the actual JSON output is parsed
  const nonThoughtText = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('\n')
    .trim();
  const fallbackText = parts
    .filter((p) => typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('\n')
    .trim();

  return {
    text: nonThoughtText || fallbackText,
    truncated: finishReason === 'MAX_TOKENS',
  };
}

async function fetchOpenAICompatibleOnce(
  settings: AISettings,
  prompt: { system: string; user: string },
  options: {
    maxOutputTokens: number;
    temperature: number;
  }
): Promise<RawLLMCallResult> {
  const endpoint = settings.endpoint.trim() || 'https://api.openai.com/v1/chat/completions';
  const model = settings.model.trim() || 'gpt-4o-mini';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: options.temperature,
      max_tokens: Math.min(16384, options.maxOutputTokens),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`LLM API request failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: {
      finish_reason?: string;
      message?: { content?: string | null; refusal?: string | null };
    }[];
  };

  const choice = data.choices?.[0];
  if (choice?.message?.refusal) {
    return {
      text: '',
      truncated: false,
      refusalReason: `The AI declined this request: ${choice.message.refusal}`,
    };
  }
  if (choice?.finish_reason === 'content_filter') {
    return {
      text: '',
      truncated: false,
      refusalReason: 'The AI filtered this response due to content policy. Try rephrasing your topic.',
    };
  }

  return {
    text: (choice?.message?.content ?? '').trim(),
    truncated: choice?.finish_reason === 'length',
  };
}

async function callLLMJson(
  settings: AISettings,
  prompt: { system: string; user: string },
  options: LLMCallOptions = {}
): Promise<Record<string, unknown>> {
  if (!settings.apiKey.trim()) {
    throw new Error('No API key configured. Please enter an API key in Settings or switch back to Demo Mode.');
  }

  const maxRetries = options.maxRetries ?? 2;
  const baseMaxOutputTokens = options.maxOutputTokens ?? 16384;
  const baseTemperature = options.temperature ?? 0.4;

  let lastError: Error | null = null;
  let currentMaxTokens = baseMaxOutputTokens;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const effectivePrompt =
      attempt === 0
        ? prompt
        : {
            system: prompt.system,
            user: [
              prompt.user,
              '',
              `IMPORTANT RETRY CORRECTION (attempt ${attempt + 1}): Your previous output failed validation (${lastError?.message ?? 'invalid JSON'}). Return ONLY a single complete, strictly valid JSON object with double-quoted property names, properly escaped strings, no markdown fences, and non-empty required arrays.`,
            ].join('\n'),
          };

    const temperature = Math.max(0.15, baseTemperature - attempt * 0.1);

    const rawResult =
      settings.mode === 'gemini'
        ? await fetchGeminiOnce(settings, effectivePrompt, {
            schema: options.schema,
            maxOutputTokens: currentMaxTokens,
            temperature,
          })
        : await fetchOpenAICompatibleOnce(settings, effectivePrompt, {
            maxOutputTokens: currentMaxTokens,
            temperature,
          });

    // Content-policy refusals should surface immediately without retrying
    if (rawResult.refusalReason) {
      throw new Error(rawResult.refusalReason);
    }

    if (!rawResult.text) {
      lastError = new Error('The AI returned an empty response.');
      continue;
    }

    try {
      const parsed = extractJsonObject(rawResult.text);
      if (options.validate) {
        const validationError = options.validate(parsed);
        if (validationError) {
          lastError = new Error(validationError);
          continue;
        }
      }
      return parsed;
    } catch (err) {
      if (rawResult.truncated) {
        // Bump output token limit on retry if response was cut off mid-JSON
        currentMaxTokens = Math.min(32768, Math.round(currentMaxTokens * 1.5));
        lastError = new Error('The AI response was truncated mid-JSON (hit output token limit).');
      } else {
        lastError = err instanceof Error ? err : new Error('Malformed JSON response from AI.');
      }
    }
  }

  throw lastError ?? new Error('Failed to obtain a valid JSON response from the AI. Please try again.');
}

/**
 * Enrich a list of Traditional Chinese words with Taiwanese Mandarin Zhuyin, Pinyin,
 * concise English meaning, part of speech, and optional usage notes.
 */
export async function enrichWordsWithAI(
  items: { hanzi: string; zhuyin: string; pinyin: string; meaning: string; pos?: string; notes?: string }[],
  settings: AISettings,
  existingLookup?: Map<string, { zhuyin: string; pinyin: string; meaning: string; pos?: string; notes?: string }>
): Promise<EnrichedWordDraft[]> {
  if (items.length === 0) return [];

  if (settings.mode === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 320));
    return enrichWordsInDemoMode(items, existingLookup);
  }

  const needsLookup = items.filter((it) => !it.zhuyin.trim() || !it.meaning.trim());
  const aiResultMap = new Map<string, EnrichedWordDraft>();

  for (let offset = 0; offset < needsLookup.length; offset += 30) {
    const chunk = needsLookup.slice(offset, offset + 30);
    const system = [
      'You are an expert Taiwanese Mandarin (臺灣華語 / 國語) lexicographer.',
      'For each Traditional Chinese word provided, return accurate Taiwan MOE Zhuyin / Bopomofo (space-separated syllables, e.g., "ㄐㄧㄝˊ ㄩㄣˋ"), Hanyu Pinyin with tone marks, concise English meaning reflecting Taiwanese usage, part of speech in English (Noun, Verb, Adjective, Adverb, Phrase, etc.), and an optional brief Taiwan usage note.',
      'Use ONLY Traditional Chinese characters. Output valid JSON ONLY.',
    ].join('\n');

    const user = [
      `Enrich these ${chunk.length} Traditional Chinese words for a Taiwanese Mandarin word bank:`,
      chunk.map((c) => c.hanzi).join('\n'),
      '',
      'Return strict JSON with this exact schema:',
      '{',
      '  "entries": [',
      '    { "hanzi": "悠遊卡", "zhuyin": "ㄧㄡ ㄧㄡˊ ㄎㄚˇ", "pinyin": "Yōuyóukǎ", "meaning": "EasyCard (Taiwan transit smartcard)", "pos": "Noun", "notes": "Optional short note" }',
      '  ]',
      '}',
    ].join('\n');

    const parsed = await callLLMJson(
      settings,
      { system, user },
      {
        schema: WORD_ENRICH_SCHEMA,
        maxOutputTokens: 8192,
        maxRetries: 2,
        validate: (p) =>
          Array.isArray(p.entries) ? null : 'Response missing "entries" array.',
      }
    );
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue;
      const obj = raw as Record<string, unknown>;
      const hanzi = String(obj.hanzi ?? '').trim();
      if (!hanzi) continue;
      aiResultMap.set(hanzi, {
        hanzi,
        zhuyin: String(obj.zhuyin ?? '').trim(),
        pinyin: String(obj.pinyin ?? '').trim(),
        meaning: String(obj.meaning ?? '').trim(),
        pos: obj.pos ? String(obj.pos).trim() : undefined,
        notes: obj.notes ? String(obj.notes).trim() : undefined,
        source: 'ai',
      });
    }
  }

  return items.map((item) => {
    const hanzi = item.hanzi.trim();
    const enriched = aiResultMap.get(hanzi);
    if (!enriched) {
      return {
        ...item,
        hanzi,
        source: item.zhuyin.trim() && item.meaning.trim() ? 'provided' : 'needs-edit',
      };
    }
    return {
      hanzi,
      zhuyin: item.zhuyin.trim() || enriched.zhuyin,
      pinyin: item.pinyin.trim() || enriched.pinyin,
      meaning: item.meaning.trim() || enriched.meaning,
      pos: item.pos?.trim() || enriched.pos,
      notes: item.notes?.trim() || enriched.notes,
      source: 'ai',
    };
  });
}

/**
 * Enrich a list of grammar patterns (e.g., "一⋯⋯就⋯⋯") with English title, usage notes,
 * Taiwanese Mandarin example, Zhuyin, and English translation.
 */
export async function enrichGrammarWithAI(
  patterns: string[],
  settings: AISettings
): Promise<EnrichedGrammarDraft[]> {
  const cleanPatterns = patterns.map((p) => p.trim()).filter(Boolean);
  if (cleanPatterns.length === 0) return [];

  if (settings.mode === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 320));
    return enrichGrammarInDemoMode(cleanPatterns);
  }

  const system = [
    'You are an expert Taiwanese Mandarin (臺灣華語 / 國語) grammar instructor.',
    'For each grammar pattern provided, generate a clear English title, concise English usage notes, a natural Taiwanese Mandarin example sentence in Traditional Chinese ONLY, accurate Taiwan MOE Zhuyin for the example, English translation, and 1–3 key Chinese matchHints strings to detect the pattern in text.',
    'Output valid JSON ONLY.',
  ].join('\n');

  const user = [
    `Enrich these ${cleanPatterns.length} Taiwanese Mandarin grammar patterns:`,
    cleanPatterns.join('\n'),
    '',
    'Return strict JSON with this exact schema:',
    '{',
    '  "grammar": [',
    '    { "pattern": "一⋯⋯就⋯⋯", "title": "As soon as ..., then ...", "notes": "...", "example": "我一到家就開始複習。", "exampleZhuyin": "ㄨㄛˇ ㄧˊ ㄉㄠˋ ㄐㄧㄚ ㄐㄧㄡˋ ㄎㄞ ㄕˇ ㄈㄨˋ ㄒㄧˊ。", "exampleEnglish": "As soon as I got home, I started reviewing.", "matchHints": ["一", "就"] }',
    '  ]',
    '}',
  ].join('\n');

  const parsed = await callLLMJson(
    settings,
    { system, user },
    {
      schema: GRAMMAR_ENRICH_SCHEMA,
      maxOutputTokens: 8192,
      maxRetries: 2,
      validate: (p) =>
        Array.isArray(p.grammar) ? null : 'Response missing "grammar" array.',
    }
  );
  const arr = Array.isArray(parsed.grammar) ? parsed.grammar : [];
  return arr
    .filter((g) => g && typeof g === 'object')
    .map((g) => {
      const obj = g as Record<string, unknown>;
      const pattern = String(obj.pattern ?? '').trim();
      return {
        pattern,
        title: String(obj.title ?? pattern).trim(),
        notes: String(obj.notes ?? '').trim(),
        example: String(obj.example ?? '').trim(),
        exampleZhuyin: obj.exampleZhuyin ? String(obj.exampleZhuyin).trim() : '',
        exampleEnglish: obj.exampleEnglish ? String(obj.exampleEnglish).trim() : '',
        matchHints: Array.isArray(obj.matchHints)
          ? obj.matchHints.map(String).filter(Boolean)
          : [pattern.slice(0, 1)],
      };
    })
    .filter((g) => Boolean(g.pattern));
}

export async function generateStoryWithService(
  req: StoryGenerationRequest,
  settings: AISettings
): Promise<StoryItem> {
  if (settings.mode === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 420));
    return generateDemoStory({
      contentType: req.contentType,
      length: req.length,
      topic: req.topic,
      unknownBudget: req.unknownBudget,
      prioritizeReview: req.prioritizeReview,
      reviewWords: req.reviewWords,
      activeGrammar: req.activeGrammar,
      priorityVocabLabel: req.priorityVocabLabel,
      priorityVocabWords: req.priorityVocabWords,
      priorityGrammarLabel: req.priorityGrammarLabel,
      priorityGrammarTargets: req.priorityGrammarTargets,
    });
  }

  const vocabPlan = buildThreeTierVocabPlan({
    activeWords: req.knownWords,
    allWords: req.allWords,
    activeGrammar: req.activeGrammar,
    reviewWords: req.reviewWords,
    priorityVocabWords: req.priorityVocabWords,
  });

  const grammarPlan = buildThreeTierGrammarPlan({
    activeGrammar: req.activeGrammar,
    allGrammar: req.allGrammar,
    priorityGrammarTargets: req.priorityGrammarTargets,
    ceiling: vocabPlan.ceiling,
  });

  const targetChars = resolveStoryTargetChars(req.length);
  const lengthPlan = computeLengthPlan(targetChars);
  // Generous token ceiling: each Hanzi word token requires ~18-24 JSON tokens plus model thinking overhead
  const outputTokenBudget = Math.min(32768, Math.max(16384, targetChars * 28 + 4096));

  const prompt = buildStoryPrompt(req, { vocabPlan, grammarPlan });
  const parsed = await callLLMJson(settings, prompt, {
    schema: STORY_RESPONSE_SCHEMA,
    maxOutputTokens: outputTokenBudget,
    maxRetries: 2,
    validate: (p) => {
      const paras = sanitizeParagraphs(p.paragraphs);
      if (paras.length === 0) {
        return 'Could not parse whole-word tokenized paragraphs from the AI response.';
      }
      return null;
    },
  });

  let paragraphs = sanitizeParagraphs(parsed.paragraphs);
  if (paragraphs.length === 0) {
    throw new Error('Could not parse whole-word tokenized paragraphs from the AI response. Please try again.');
  }

  const title =
    typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : '臺灣華語閱讀短文';
  let englishSummary = typeof parsed.englishSummary === 'string' ? parsed.englishSummary : '';
  const grammarUsedSet = new Set<string>(
    Array.isArray(parsed.grammarUsed) ? parsed.grammarUsed.map(String) : []
  );
  const reviewIncludedSet = new Set<string>(
    Array.isArray(parsed.reviewWordsIncluded) ? parsed.reviewWordsIncluded.map(String) : []
  );
  const priorityIncludedSet = new Set<string>(
    Array.isArray(parsed.priorityWordsIncluded) ? parsed.priorityWordsIncluded.map(String) : []
  );

  // Post-generation length validation: if actual Hanzi count is < 80% of target,
  // run up to 2 seamless continuation passes so the final passage reliably hits the requested length.
  let currentHanzi = countHanziInParagraphs(paragraphs);
  for (let pass = 0; pass < 2 && currentHanzi < lengthPlan.minAcceptable; pass += 1) {
    const remaining = Math.max(60, lengthPlan.targetChars - currentHanzi);
    const contPrompt = buildStoryContinuationPrompt(
      req,
      title,
      paragraphs,
      currentHanzi,
      remaining,
      vocabPlan,
      grammarPlan
    );

    try {
      const contParsed = await callLLMJson(settings, contPrompt, {
        schema: CONTINUATION_RESPONSE_SCHEMA,
        maxOutputTokens: Math.min(24576, Math.max(12288, remaining * 28 + 4096)),
        maxRetries: 1,
        validate: (p) => {
          const extra = sanitizeParagraphs(p.paragraphs);
          return extra.length > 0 ? null : 'Continuation returned empty paragraphs.';
        },
      });

      const extraParagraphs = sanitizeParagraphs(contParsed.paragraphs);
      const addedHanzi = countHanziInParagraphs(extraParagraphs);
      if (addedHanzi < 15) break;

      paragraphs = [...paragraphs, ...extraParagraphs];
      currentHanzi += addedHanzi;

      if (typeof contParsed.englishSummary === 'string' && contParsed.englishSummary.trim()) {
        englishSummary = contParsed.englishSummary.trim();
      }
      if (Array.isArray(contParsed.grammarUsed)) {
        contParsed.grammarUsed.forEach((g) => grammarUsedSet.add(String(g)));
      }
      if (Array.isArray(contParsed.reviewWordsIncluded)) {
        contParsed.reviewWordsIncluded.forEach((w) => reviewIncludedSet.add(String(w)));
      }
      if (Array.isArray(contParsed.priorityWordsIncluded)) {
        contParsed.priorityWordsIncluded.forEach((w) => priorityIncludedSet.add(String(w)));
      }
    } catch {
      // Preserve the valid initial passage if an optional length-expansion call fails
      break;
    }
  }

  return {
    id: `story-${Date.now()}`,
    title,
    titleZhuyin: typeof parsed.titleZhuyin === 'string' ? parsed.titleZhuyin : undefined,
    contentType: req.contentType,
    length: req.length,
    topic: req.topic?.trim() || undefined,
    unknownBudget: req.unknownBudget,
    paragraphs,
    englishSummary,
    grammarUsed: Array.from(grammarUsedSet),
    reviewWordsIncluded: Array.from(reviewIncludedSet),
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
    priorityWordsIncluded: Array.from(priorityIncludedSet),
    createdAt: Date.now(),
    sourceMode: 'ai',
  };
}

export async function adaptTextWithService(
  req: TextAdaptationRequest,
  settings: AISettings
): Promise<AdaptedTextItem> {
  if (settings.mode === 'demo' || !settings.apiKey.trim()) {
    await new Promise((r) => setTimeout(r, 420));
    const item = generateDemoAdaptation({
      sourceText: req.sourceText,
      mode: req.mode,
      prioritizeReview: req.prioritizeReview,
      reviewWords: req.reviewWords,
      activeGrammar: req.activeGrammar,
    });
    return {
      ...item,
      priorityVocabLabel: req.priorityVocabLabel,
      priorityGrammarLabel: req.priorityGrammarLabel,
    };
  }

  const prompt = buildAdaptationPrompt(req);
  const estimatedOutputTokens = Math.min(
    32768,
    Math.max(16384, req.sourceText.trim().length * 16 + 4096)
  );
  const parsed = await callLLMJson(settings, prompt, {
    schema: ADAPTATION_RESPONSE_SCHEMA,
    maxOutputTokens: estimatedOutputTokens,
    maxRetries: 2,
    validate: (p) => {
      const paras = sanitizeParagraphs(p.paragraphs);
      if (paras.length === 0) {
        return 'Could not parse whole-word tokenized paragraphs from the AI adaptation.';
      }
      return null;
    },
  });

  const paragraphs = sanitizeParagraphs(parsed.paragraphs);
  if (paragraphs.length === 0) {
    throw new Error('Could not parse whole-word tokenized paragraphs from the AI adaptation. Please try again.');
  }

  const adaptations = Array.isArray(parsed.adaptations)
    ? parsed.adaptations
        .filter((a) => a && typeof a === 'object')
        .map((a) => {
          const obj = a as Record<string, unknown>;
          return {
            original: String(obj.original ?? ''),
            adapted: String(obj.adapted ?? ''),
            zhuyin: String(obj.zhuyin ?? ''),
            pinyin: obj.pinyin ? String(obj.pinyin) : undefined,
            reason: String(obj.reason ?? ''),
          };
        })
    : [];

  return {
    id: `adapt-${Date.now()}`,
    originalText: req.sourceText.trim(),
    mode: req.mode,
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : '分級改寫文本',
    paragraphs,
    englishSummary: typeof parsed.englishSummary === 'string' ? parsed.englishSummary : '',
    adaptations,
    grammarUsed: Array.isArray(parsed.grammarUsed) ? parsed.grammarUsed.map(String) : [],
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
    createdAt: Date.now(),
    sourceMode: 'ai',
  };
}
