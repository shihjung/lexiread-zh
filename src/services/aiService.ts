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
  inferLearnerProficiency,
  sampleProgressionWeightedGrammar,
  sampleProgressionWeightedVocab,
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
  reviewWords: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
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
  reviewWords: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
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
    '5. NATURAL, LEVEL-CALIBRATED VOCABULARY (NON-RESTRICTIVE): NEVER restrict yourself strictly to words in the learner\'s lists. Use the active vocabulary & grammar lists to gauge the learner\'s overall Taiwanese Mandarin proficiency level, and feel completely free to use ANY natural, level-appropriate Taiwanese Mandarin words, collocations, and idioms that make the passage flow naturally. Treat the provided word lists purely as POSITIVE EXPOSURE TARGETS — giving extra natural exposure to the learner\'s MOST ADVANCED / NEWEST active books and levels (plus Priority Focus and Review/Hard words) because those are what they are actively studying right now.',
    '6. NATURAL NATIVE GRAMMAR FIRST (NON-RESTRICTIVE): Always write natural, idiomatic, native-sounding Taiwanese Mandarin using whatever grammar fits the topic and inferred proficiency level best. NEVER produce awkward, robotic, or unnatural sentences just to avoid unlisted grammar or to force-fit a pattern. Treat active/priority grammar lists purely as POSITIVE EXPOSURE TARGETS — naturally favoring the learner\'s MOST ADVANCED / NEWEST active grammar patterns.',
    '7. OUTPUT FORMAT: Respond with valid JSON ONLY (no markdown code fences or extra prose).',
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

export function buildStoryPrompt(req: StoryGenerationRequest): { system: string; user: string } {
  const inferredLevel = inferLearnerProficiency(req.knownWords, req.activeGrammar);

  const weightedKnown = sampleProgressionWeightedVocab(req.knownWords, 320);
  const advancedKnown = weightedKnown.advancedWords.map((w) => w.hanzi);
  const supportingKnown = weightedKnown.supportingWords.map((w) => w.hanzi);

  const weightedPriorityVocab = sampleProgressionWeightedVocab(req.priorityVocabWords ?? [], 100);
  const priorityVocab = weightedPriorityVocab.combined.map((w) => w.hanzi);

  const hardWords = req.reviewWords.filter((w) => w.status === 'hard').map((w) => w.hanzi);
  const reviewWords = req.reviewWords.filter((w) => w.status === 'review').map((w) => w.hanzi);

  const allEnabledGrammar = req.activeGrammar.filter((g) => g.enabled);
  const weightedGrammar = sampleProgressionWeightedGrammar(allEnabledGrammar, 48);
  const advancedGrammar = weightedGrammar.advancedGrammar.map((g) => `${g.pattern} (${g.title})`);
  const supportingGrammar = weightedGrammar.supportingGrammar.map(
    (g) => `${g.pattern} (${g.title})`
  );

  const weightedPriorityGrammar = sampleProgressionWeightedGrammar(
    req.priorityGrammarTargets ?? [],
    24
  );
  const priorityGrammar = weightedPriorityGrammar.combined.map(
    (g) => `${g.pattern} (${g.title})`
  );

  const targetChars = resolveStoryTargetChars(req.length);
  const minChars = Math.round((targetChars * 0.85) / 10) * 10;
  const maxChars = Math.round((targetChars * 1.15) / 10) * 10;
  const paraRange =
    targetChars <= 150
      ? '1–2 paragraphs'
      : targetChars <= 250
        ? '2–3 paragraphs'
        : targetChars <= 450
          ? '3–4 paragraphs'
          : targetChars <= 700
            ? '4–6 paragraphs'
            : '6–9 paragraphs';
  const targetCharRange = `Roughly ${minChars}–${maxChars} Traditional Chinese characters (~${targetChars} chars ROM, ${paraRange}); exact count is not required — prioritize natural pacing and flow`;

  const vocabPoolLines: string[] = [];
  if (advancedKnown.length > 0 && supportingKnown.length > 0) {
    vocabPoolLines.push(
      `  • PRIMARY EXPOSURE TARGETS — NEWEST / MOST ADVANCED ACTIVE VOCABULARY (${advancedKnown.length} sampled from ${weightedKnown.advancedTierLabel || 'highest active level'}): Give extra natural exposure to words from this tier since the learner is actively studying them right now: [${advancedKnown.join('、')}]`
    );
    vocabPoolLines.push(
      `  • Supporting Earlier Vocabulary (${supportingKnown.length} weighted sample from ${weightedKnown.supportingTierLabel || 'earlier active levels'}): [${supportingKnown.join('、')}]`
    );
  } else {
    const allSample = [...advancedKnown, ...supportingKnown];
    vocabPoolLines.push(
      `  • Active Vocabulary Exposure Targets (${allSample.length} words, weighted toward newest chapters): ${allSample.join('、') || '(general beginner vocabulary)'}`
    );
  }

  const grammarPoolLines: string[] = [];
  if (advancedGrammar.length > 0 && supportingGrammar.length > 0) {
    grammarPoolLines.push(
      `  • PRIMARY EXPOSURE TARGETS — NEWEST / MOST ADVANCED GRAMMAR (${advancedGrammar.length} from ${weightedGrammar.advancedTierLabel || 'highest active level'}): ${advancedGrammar.join('；')}`
    );
    grammarPoolLines.push(
      `  • Supporting Earlier Grammar (${supportingGrammar.length} from ${weightedGrammar.supportingTierLabel || 'earlier active levels'}): ${supportingGrammar.join('；')}`
    );
  } else if (advancedGrammar.length + supportingGrammar.length > 0) {
    const merged = [...advancedGrammar, ...supportingGrammar];
    grammarPoolLines.push(
      `  • Active Grammar Exposure Targets (${allEnabledGrammar.length} enabled, showing ${merged.length} weighted toward newest chapters): ${merged.join('；')}`
    );
  } else {
    grammarPoolLines.push(
      '  • Grammar Exposure Targets: Use natural everyday Taiwanese sentence structures at the learner\'s level.'
    );
  }

  const user = [
    `Create an engaging Taiwanese Mandarin reading piece that feels natural and authentic to a native Taiwanese speaker.`,
    `- Content Type: ${CONTENT_TYPE_LABELS[req.contentType]}`,
    `- Target Length: ${targetCharRange}`,
    `- Inferred Learner Proficiency Level: ${inferredLevel}`,
    `- Difficulty & Stretch Calibration (~${req.unknownBudget}% stretch): Write naturally at the inferred proficiency level above. Feel completely free to use ANY natural, level-appropriate Taiwanese Mandarin words and expressions (even if not listed below) so the text flows smoothly, while sprinkling in roughly ~${req.unknownBudget}% slightly above-level/unfamiliar stretch words for natural i+1 growth.`,
    req.topic?.trim() ? `- Topic / Tone: ${req.topic.trim()}` : '- Topic / Tone: Authentic everyday life in Taiwan',
    '- VOCABULARY GUIDELINE (NON-RESTRICTIVE EXPOSURE TARGETS — NOT AN ALLOWLIST): Never force awkward wording just to stay inside these lists. Simply look for natural places to weave in words from the learner\'s newest/most advanced lists below so they get meaningful exposure to what they are currently studying:',
    ...vocabPoolLines,
    priorityVocab.length > 0
      ? `  • VOCABULARY PRIORITY FOCUS ("${req.priorityVocabLabel}", ${priorityVocab.length} words weighted toward newest chapters): Give extra natural exposure to words from this priority set where they fit the story: [${priorityVocab.join('、')}].`
      : '  • Vocabulary Priority Focus: Auto-weighted toward the learner\'s newest/most advanced active books and levels above.',
    req.prioritizeReview
      ? `- PRIORITIZE REVIEW & HARD WORDS (ENABLED): Where natural, weave in these Hard words (highest priority): [${hardWords.join('、') || 'none'}] and Review words: [${reviewWords.join('、') || 'none'}].`
      : '- Prioritize Review/Hard words: Disabled.',
    '- GRAMMAR GUIDELINE (NATURAL FIRST, NON-RESTRICTIVE): Always use whatever Mandarin grammar sounds most natural and native at the inferred level. Never distort phrasing to avoid unlisted grammar or force a pattern; simply treat the patterns below as positive exposure targets weighted toward the learner\'s newest/most advanced lessons:',
    priorityGrammar.length > 0
      ? `  • GRAMMAR PRIORITY PRACTICE ("${req.priorityGrammarLabel}"): Where natural, weave in these priority grammar patterns: [${priorityGrammar.join('；')}].`
      : '  • Grammar Priority Practice: Auto-weighted toward the newest/most advanced active grammar patterns below.',
    ...grammarPoolLines,
    '',
    'Return strict JSON with this exact schema:',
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

export function buildAdaptationPrompt(req: TextAdaptationRequest): { system: string; user: string } {
  const inferredLevel = inferLearnerProficiency(req.knownWords, req.activeGrammar);

  const weightedKnown = sampleProgressionWeightedVocab(req.knownWords, 320);
  const advancedKnown = weightedKnown.advancedWords.map((w) => w.hanzi);
  const supportingKnown = weightedKnown.supportingWords.map((w) => w.hanzi);

  const weightedPriorityVocab = sampleProgressionWeightedVocab(req.priorityVocabWords ?? [], 100);
  const priorityVocab = weightedPriorityVocab.combined.map((w) => w.hanzi);

  const hardWords = req.reviewWords.filter((w) => w.status === 'hard').map((w) => w.hanzi);
  const reviewWords = req.reviewWords.filter((w) => w.status === 'review').map((w) => w.hanzi);

  const allEnabledGrammar = req.activeGrammar.filter((g) => g.enabled);
  const weightedGrammar = sampleProgressionWeightedGrammar(allEnabledGrammar, 48);
  const advancedGrammar = weightedGrammar.advancedGrammar.map((g) => `${g.pattern} (${g.title})`);
  const supportingGrammar = weightedGrammar.supportingGrammar.map(
    (g) => `${g.pattern} (${g.title})`
  );

  const weightedPriorityGrammar = sampleProgressionWeightedGrammar(
    req.priorityGrammarTargets ?? [],
    24
  );
  const priorityGrammar = weightedPriorityGrammar.combined.map(
    (g) => `${g.pattern} (${g.title})`
  );

  const vocabPoolLines: string[] = [];
  if (advancedKnown.length > 0 && supportingKnown.length > 0) {
    vocabPoolLines.push(
      `  • PRIMARY EXPOSURE TARGETS — NEWEST / MOST ADVANCED ACTIVE VOCABULARY (${advancedKnown.length} sampled from ${weightedKnown.advancedTierLabel || 'highest active level'}): When multiple natural Taiwanese phrasings fit the source meaning, prefer words from this tier over simpler beginner synonyms: [${advancedKnown.join('、')}]`
    );
    vocabPoolLines.push(
      `  • Supporting Earlier Vocabulary (${supportingKnown.length} weighted sample from ${weightedKnown.supportingTierLabel || 'earlier active levels'}): [${supportingKnown.join('、')}]`
    );
  } else {
    const allSample = [...advancedKnown, ...supportingKnown];
    vocabPoolLines.push(
      `  • Active Vocabulary Exposure Targets (${allSample.length} words, weighted toward newest chapters): ${allSample.join('、') || '(general beginner vocabulary)'}`
    );
  }

  const grammarPoolLines: string[] = [];
  if (advancedGrammar.length > 0 && supportingGrammar.length > 0) {
    grammarPoolLines.push(
      `  • PRIMARY EXPOSURE TARGETS — NEWEST / MOST ADVANCED GRAMMAR (${advancedGrammar.length} from ${weightedGrammar.advancedTierLabel || 'highest active level'}): ${advancedGrammar.join('；')}`
    );
    grammarPoolLines.push(
      `  • Supporting Earlier Grammar (${supportingGrammar.length} from ${weightedGrammar.supportingTierLabel || 'earlier active levels'}): ${supportingGrammar.join('；')}`
    );
  } else if (advancedGrammar.length + supportingGrammar.length > 0) {
    const merged = [...advancedGrammar, ...supportingGrammar];
    grammarPoolLines.push(
      `  • Active Grammar Exposure Targets (${merged.length} weighted toward newest chapters): ${merged.join('；')}`
    );
  } else {
    grammarPoolLines.push('  • Grammar Exposure Targets: Natural clear sentences at the learner\'s level.');
  }

  const user = [
    'Translate and/or adapt the source text below into natural, native-sounding Traditional Chinese (Taiwanese Mandarin / 臺灣華語) calibrated to the learner\'s level.',
    `- Mode: ${req.mode === 'summary' ? 'Key Points Summary (concise 1–2 paragraphs capturing main ideas)' : 'Full Adapted Translation (preserve key details in clear, natural Taiwanese Mandarin)'}`,
    `- Inferred Learner Proficiency Level: ${inferredLevel}`,
    `- Comprehensibility Calibration (~${req.knownWordEmphasis}% target): Write naturally at the inferred level above. Do NOT restrict yourself strictly to the listed words — feel free to use any natural, level-appropriate Taiwanese Mandarin vocabulary needed to convey the source accurately and smoothly.`,
    '- VOCABULARY GUIDELINE (NON-RESTRICTIVE EXPOSURE TARGETS — NOT AN ALLOWLIST): Prefer natural words from the learner\'s newest/most advanced active lists below when they fit the meaning smoothly:',
    ...vocabPoolLines,
    priorityVocab.length > 0
      ? `  • VOCABULARY PRIORITY FOCUS ("${req.priorityVocabLabel}"): Prefer words from this priority set whenever they fit naturally: [${priorityVocab.join('、')}].`
      : '  • Vocabulary Priority Focus: Auto-weighted toward the learner\'s newest/most advanced active books and levels above.',
    req.prioritizeReview
      ? `- PRIORITIZE REVIEW & HARD WORDS (ENABLED): Where natural, prefer these Hard words: [${hardWords.join('、') || 'none'}] and Review words: [${reviewWords.join('、') || 'none'}].`
      : '- Prioritize Review/Hard words: Disabled.',
    '- GRAMMAR GUIDELINE (NATURAL FIRST, NON-RESTRICTIVE): Always use natural, idiomatic Taiwanese Mandarin grammar that faithfully conveys the source meaning at the learner\'s inferred level. Never make sentences sound awkward just to avoid unlisted grammar; treat the patterns below strictly as positive exposure targets weighted toward the learner\'s newest/most advanced lessons:',
    priorityGrammar.length > 0
      ? `  • GRAMMAR PRIORITY PRACTICE ("${req.priorityGrammarLabel}"): Prefer using these grammar patterns where they fit naturally: [${priorityGrammar.join('；')}].`
      : '  • Grammar Priority Practice: Auto-weighted toward the newest/most advanced active grammar patterns below.',
    ...grammarPoolLines,
    '- If the input is Simplified Chinese or Mainland Mandarin, convert to Traditional Chinese and localize vocabulary to Taiwanese Mandarin (e.g., 地鐵→捷運, 盒飯→便當, 屏幕→螢幕, 軟件→軟體, 博客→部落格).',
    '',
    'SOURCE TEXT:',
    '"""',
    req.sourceText.trim(),
    '"""',
    '',
    'Return strict JSON with this exact schema:',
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

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice = firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
  return JSON.parse(jsonSlice) as Record<string, unknown>;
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

async function callLLMJson(
  settings: AISettings,
  prompt: { system: string; user: string }
): Promise<Record<string, unknown>> {
  if (!settings.apiKey.trim()) {
    throw new Error('No API key configured. Please enter an API key in Settings or switch back to Demo Mode.');
  }

  if (settings.mode === 'gemini') {
    const model = settings.model.trim() || 'gemini-2.5-flash';
    const url =
      settings.endpoint.trim() ||
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': settings.apiKey.trim(),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Gemini API request failed (${response.status}): ${errText.slice(0, 180)}`);
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini returned an empty response. Please check your model settings.');
    return extractJsonObject(text);
  }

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
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`LLM API request failed (${response.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('The AI returned an empty response. Please try again.');
  return extractJsonObject(content);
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

  // Separate items that already have Zhuyin + meaning from those needing AI lookup
  const needsLookup = items.filter((it) => !it.zhuyin.trim() || !it.meaning.trim());
  const aiResultMap = new Map<string, EnrichedWordDraft>();

  // Process in chunks of 30 words so large lists never hit token limits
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

    const parsed = await callLLMJson(settings, { system, user });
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

  const parsed = await callLLMJson(settings, { system, user });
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

  const prompt = buildStoryPrompt(req);
  const parsed = await callLLMJson(settings, prompt);
  const paragraphs = sanitizeParagraphs(parsed.paragraphs);
  if (paragraphs.length === 0) {
    throw new Error('Could not parse whole-word tokenized paragraphs from the AI response. Please try again.');
  }

  return {
    id: `story-${Date.now()}`,
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : '臺灣華語閱讀短文',
    titleZhuyin: typeof parsed.titleZhuyin === 'string' ? parsed.titleZhuyin : undefined,
    contentType: req.contentType,
    length: req.length,
    topic: req.topic?.trim() || undefined,
    unknownBudget: req.unknownBudget,
    paragraphs,
    englishSummary: typeof parsed.englishSummary === 'string' ? parsed.englishSummary : '',
    grammarUsed: Array.isArray(parsed.grammarUsed)
      ? parsed.grammarUsed.map(String)
      : [],
    reviewWordsIncluded: Array.isArray(parsed.reviewWordsIncluded)
      ? parsed.reviewWordsIncluded.map(String)
      : [],
    priorityVocabLabel: req.priorityVocabLabel,
    priorityGrammarLabel: req.priorityGrammarLabel,
    priorityWordsIncluded: Array.isArray(parsed.priorityWordsIncluded)
      ? parsed.priorityWordsIncluded.map(String)
      : [],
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
  const parsed = await callLLMJson(settings, prompt);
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
