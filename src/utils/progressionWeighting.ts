import type { DeduplicatedWord, GrammarTarget } from '../types';

export interface ProgressionInfo {
  score: number;
  tierKey: string;
  tierLabel: string;
  isLearnedFromReading: boolean;
}

export interface WeightedVocabSample {
  /** Highest/newest active tier words (heavily weighted in AI prompts) */
  advancedWords: DeduplicatedWord[];
  /** Earlier foundational tier words (exponentially decayed weight, used as natural glue) */
  supportingWords: DeduplicatedWord[];
  /** Human-readable label of the top active tier(s), e.g. "Dangdai Book 3" */
  advancedTierLabel: string;
  /** Human-readable label of earlier active tier(s), e.g. "Dangdai Book 2, Dangdai Book 1" */
  supportingTierLabel: string;
  /** Combined ordered list (advanced first, then supporting) */
  combined: DeduplicatedWord[];
}

export interface WeightedGrammarSample {
  advancedGrammar: GrammarTarget[];
  supportingGrammar: GrammarTarget[];
  advancedTierLabel: string;
  supportingTierLabel: string;
  combined: GrammarTarget[];
}

/**
 * Compute a numeric progression score for a vocabulary/grammar list so more advanced
 * books, higher TOCFL levels, and later lessons consistently rank above earlier ones.
 */
export function getListProgression(
  listId: string,
  sourceId?: string,
  label?: string
): ProgressionInfo {
  // 1. Dangdai Textbook: list-dangdai-b{book}-l{lesson}
  const ddList = /^list-dangdai-b(\d+)-l(\d+)$/i.exec(listId);
  if (ddList) {
    const book = Number(ddList[1]);
    const lesson = Number(ddList[2]);
    return {
      score: book * 100 + lesson,
      tierKey: `dangdai-b${book}`,
      tierLabel: `Dangdai Book ${book}`,
      isLearnedFromReading: false,
    };
  }

  const ddSource = /^src-dangdai-b(\d+)$/i.exec(sourceId ?? '');
  if (ddSource) {
    const book = Number(ddSource[1]);
    return {
      score: book * 100 + 5,
      tierKey: `dangdai-b${book}`,
      tierLabel: `Dangdai Book ${book}`,
      isLearnedFromReading: false,
    };
  }

  // 2. TOCFL Levels 1–5: list-tocfl-l{level}
  const tocflList = /^list-tocfl-l(\d+)$/i.exec(listId);
  if (tocflList) {
    const level = Number(tocflList[1]);
    return {
      // Align TOCFL Levels 1–5 roughly alongside Dangdai Books 1–6
      score: level * 115,
      tierKey: `tocfl-l${level}`,
      tierLabel: `TOCFL Level ${level}`,
      isLearnedFromReading: false,
    };
  }

  // 3. Learned from Reading (user's newly acquired reading vocabulary)
  if (sourceId === 'src-learned' || listId === 'list-learned-default') {
    return {
      score: -1, // Resolved dynamically relative to user's highest active tier
      tierKey: 'learned-reading',
      tierLabel: 'Learned from Reading',
      isLearnedFromReading: true,
    };
  }

  // 4. Custom sources/lists: detect Book/Level/Chapter/Lesson numbers if present
  const text = `${label ?? ''} ${listId}`;
  const bookMatch = /\b(?:book|vol(?:ume)?)\s*(\d+)/i.exec(text);
  const levelMatch = /\b(?:level|lv\.?|hsk|tocfl)\s*(\d+)/i.exec(text);
  const chapterMatch = /\b(?:lesson|ch(?:apter)?\.?|unit|l)\s*0*(\d+)/i.exec(text);

  if (bookMatch) {
    const book = Number(bookMatch[1]);
    const ch = chapterMatch ? Number(chapterMatch[1]) : 5;
    return {
      score: book * 100 + ch,
      tierKey: `custom-b${book}`,
      tierLabel: `Book ${book}`,
      isLearnedFromReading: false,
    };
  }

  if (levelMatch) {
    const lv = Number(levelMatch[1]);
    return {
      score: lv * 115,
      tierKey: `custom-l${lv}`,
      tierLabel: `Level ${lv}`,
      isLearnedFromReading: false,
    };
  }

  if (chapterMatch) {
    const ch = Number(chapterMatch[1]);
    return {
      score: 150 + ch * 4,
      tierKey: sourceId || listId,
      tierLabel: label?.split('·')[0]?.trim() || 'Custom List',
      isLearnedFromReading: false,
    };
  }

  return {
    score: 200,
    tierKey: sourceId || listId,
    tierLabel: label?.split('·')[0]?.trim() || 'Custom List',
    isLearnedFromReading: false,
  };
}

/**
 * Weighted random sampling without replacement (Efraimidis–Spirakis algorithm).
 * Items with higher `weight` are proportionally much more likely to be selected,
 * while still producing fresh varied subsets on each generation.
 */
function weightedSampleWithoutReplacement<T>(
  items: { item: T; weight: number }[],
  count: number
): T[] {
  if (items.length <= count) {
    return [...items]
      .sort((a, b) => b.weight - a.weight)
      .map((entry) => entry.item);
  }

  const scored = items.map((entry) => {
    const safeWeight = Math.max(0.0001, entry.weight);
    // Clamp Math.random() away from 0 so Math.log is always finite
    const u = Math.max(1e-9, Math.random());
    const key = Math.log(u) / safeWeight;
    return { item: entry.item, key };
  });

  scored.sort((a, b) => b.key - a.key);
  return scored.slice(0, count).map((s) => s.item);
}

function isTextbookCharacterName(word: DeduplicatedWord): boolean {
  return word.notes?.trim().toLowerCase() === 'character name';
}

/**
 * Determine a deduplicated word's effective progression score across its enabled lists.
 * Uses the MINIMUM score among standard curriculum lists so foundational Book 1 words
 * that also overlap with higher TOCFL levels stay classified as foundational rather
 * than crowding out genuine newly-learned Book 3/4/5/6 words.
 */
export function getWordProgression(
  word: DeduplicatedWord,
  fallbackTopScore: number
): ProgressionInfo {
  const activeMemberships = word.memberships.filter((m) => m.enabled);
  const candidates = activeMemberships.length > 0 ? activeMemberships : word.memberships;

  let bestStandard: ProgressionInfo | null = null;
  let hasLearnedReading = false;

  for (const m of candidates) {
    const info = getListProgression(m.listId, m.sourceId, m.label);
    if (info.isLearnedFromReading) {
      hasLearnedReading = true;
      continue;
    }
    if (!bestStandard || info.score < bestStandard.score) {
      bestStandard = info;
    }
  }

  if (bestStandard) {
    return bestStandard;
  }

  if (hasLearnedReading) {
    return {
      score: fallbackTopScore + 15,
      tierKey: 'learned-reading',
      tierLabel: 'Learned from Reading',
      isLearnedFromReading: true,
    };
  }

  return {
    score: 200,
    tierKey: 'general',
    tierLabel: 'Active Pool',
    isLearnedFromReading: false,
  };
}

/**
 * Sample vocabulary from the active (or priority) pool with strong weighting toward
 * the learner's most advanced / newest learned books, levels, and chapters.
 *
 * Example: When Dangdai Books 1, 2, and 3 are active, ~62% of sampled words come
 * from Book 3 (the newest/least-memorized tier), ~26% from Book 2, and ~12% from Book 1.
 */
export function sampleProgressionWeightedVocab(
  words: DeduplicatedWord[],
  totalBudget = 320
): WeightedVocabSample {
  const usable = words.filter((w) => !isTextbookCharacterName(w));
  const pool = usable.length > 0 ? usable : words;

  if (pool.length === 0) {
    return {
      advancedWords: [],
      supportingWords: [],
      advancedTierLabel: '',
      supportingTierLabel: '',
      combined: [],
    };
  }

  // First pass: find highest standard curriculum score so "Learned from Reading" sits alongside top tier
  let maxStandardScore = 150;
  for (const w of pool) {
    const active = w.memberships.filter((m) => m.enabled);
    const list = active.length > 0 ? active : w.memberships;
    for (const m of list) {
      const info = getListProgression(m.listId, m.sourceId, m.label);
      if (!info.isLearnedFromReading && info.score > maxStandardScore) {
        maxStandardScore = info.score;
      }
    }
  }

  const annotated = pool.map((w) => ({
    word: w,
    prog: getWordProgression(w, maxStandardScore),
  }));

  // Compute tier-level maximum scores to identify the top/newest tier cleanly
  const tierMaxScore = new Map<string, { score: number; label: string }>();
  for (const a of annotated) {
    const prev = tierMaxScore.get(a.prog.tierKey);
    if (!prev || a.prog.score > prev.score) {
      tierMaxScore.set(a.prog.tierKey, { score: a.prog.score, label: a.prog.tierLabel });
    }
  }

  const scores = annotated.map((a) => a.prog.score);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const span = Math.max(1, maxScore - minScore);

  // Anything within 65 points of the highest score (e.g., all lessons of Book 3 when Books 1–3 are active,
  // or Book 3 + TOCFL Level 3 together, plus newly learned reading words) forms the Advanced/Newest tier.
  const advancedCutoff = span >= 60 ? maxScore - 65 : maxScore - span * 0.4;

  const advancedCandidates = annotated.filter((a) => a.prog.score >= advancedCutoff);
  const supportingCandidates = annotated.filter((a) => a.prog.score < advancedCutoff);

  // Allocate ~62% of budget to the newest/most advanced tier, ~38% to supporting earlier tiers
  let advancedQuota =
    supportingCandidates.length === 0
      ? totalBudget
      : Math.min(advancedCandidates.length, Math.round(totalBudget * 0.62));
  let supportingQuota = Math.min(supportingCandidates.length, totalBudget - advancedQuota);

  // If supporting had fewer words than its share, give the leftover slots back to advanced
  if (advancedQuota + supportingQuota < totalBudget && advancedCandidates.length > advancedQuota) {
    advancedQuota = Math.min(advancedCandidates.length, totalBudget - supportingQuota);
  }
  if (advancedQuota + supportingQuota < totalBudget && supportingCandidates.length > supportingQuota) {
    supportingQuota = Math.min(supportingCandidates.length, totalBudget - advancedQuota);
  }

  // Within the advanced tier, weight later lessons slightly higher (e.g. L12 > L01 in Book 3)
  const advScores = advancedCandidates.map((a) => a.prog.score);
  const advMin = advScores.length > 0 ? Math.min(...advScores) : 0;
  const advSpan = Math.max(1, (advScores.length > 0 ? Math.max(...advScores) : 1) - advMin);

  const advancedWords = weightedSampleWithoutReplacement(
    advancedCandidates.map((a) => {
      const rel = (a.prog.score - advMin) / advSpan;
      // Later chapters within the highest book get up to 2.2x weight
      const weight = 1 + rel * 1.2;
      return { item: a.word, weight };
    }),
    advancedQuota
  );

  // Within earlier supporting tiers, apply strong exponential decay so e.g. Book 2 >> Book 1
  const supScores = supportingCandidates.map((a) => a.prog.score);
  const supMin = supScores.length > 0 ? Math.min(...supScores) : 0;
  const supSpan = Math.max(1, (supScores.length > 0 ? Math.max(...supScores) : 1) - supMin);

  const supportingWords = weightedSampleWithoutReplacement(
    supportingCandidates.map((a) => {
      const rel = (a.prog.score - supMin) / supSpan;
      // Exponential curve (~3.5x weight for Book 2 over Book 1)
      const weight = Math.pow(3.5, rel);
      return { item: a.word, weight };
    }),
    supportingQuota
  );

  const uniqueLabelsDescending = (items: typeof annotated): string => {
    const labelScore = new Map<string, number>();
    for (const a of items) {
      const prev = labelScore.get(a.prog.tierLabel) ?? -Infinity;
      if (a.prog.score > prev) labelScore.set(a.prog.tierLabel, a.prog.score);
    }
    return Array.from(labelScore.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lbl]) => lbl)
      .slice(0, 4)
      .join(', ');
  };

  return {
    advancedWords,
    supportingWords,
    advancedTierLabel: uniqueLabelsDescending(advancedCandidates),
    supportingTierLabel: uniqueLabelsDescending(supportingCandidates),
    combined: [...advancedWords, ...supportingWords],
  };
}

/**
 * Sample grammar patterns with strong weighting toward the learner's most advanced
 * active books/lessons (e.g., Book 3 grammar heavily prioritized when Books 1–3 are active).
 */
export function sampleProgressionWeightedGrammar(
  grammarList: GrammarTarget[],
  totalBudget = 48
): WeightedGrammarSample {
  if (grammarList.length === 0) {
    return {
      advancedGrammar: [],
      supportingGrammar: [],
      advancedTierLabel: '',
      supportingTierLabel: '',
      combined: [],
    };
  }

  const annotated = grammarList.map((g) => ({
    grammar: g,
    prog: getListProgression(g.listId ?? '', g.sourceId, g.notes),
  }));

  const scores = annotated.map((a) => a.prog.score);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const span = Math.max(1, maxScore - minScore);

  const advancedCutoff = span >= 60 ? maxScore - 65 : maxScore - span * 0.4;
  const advancedCandidates = annotated.filter((a) => a.prog.score >= advancedCutoff);
  const supportingCandidates = annotated.filter((a) => a.prog.score < advancedCutoff);

  let advancedQuota =
    supportingCandidates.length === 0
      ? totalBudget
      : Math.min(advancedCandidates.length, Math.round(totalBudget * 0.65));
  let supportingQuota = Math.min(supportingCandidates.length, totalBudget - advancedQuota);

  if (advancedQuota + supportingQuota < totalBudget && advancedCandidates.length > advancedQuota) {
    advancedQuota = Math.min(advancedCandidates.length, totalBudget - supportingQuota);
  }
  if (advancedQuota + supportingQuota < totalBudget && supportingCandidates.length > supportingQuota) {
    supportingQuota = Math.min(supportingCandidates.length, totalBudget - advancedQuota);
  }

  const advScores = advancedCandidates.map((a) => a.prog.score);
  const advMin = advScores.length > 0 ? Math.min(...advScores) : 0;
  const advSpan = Math.max(1, (advScores.length > 0 ? Math.max(...advScores) : 1) - advMin);

  const advancedGrammar = weightedSampleWithoutReplacement(
    advancedCandidates.map((a) => {
      const rel = (a.prog.score - advMin) / advSpan;
      return { item: a.grammar, weight: 1 + rel * 1.2 };
    }),
    advancedQuota
  );

  const supScores = supportingCandidates.map((a) => a.prog.score);
  const supMin = supScores.length > 0 ? Math.min(...supScores) : 0;
  const supSpan = Math.max(1, (supScores.length > 0 ? Math.max(...supScores) : 1) - supMin);

  const supportingGrammar = weightedSampleWithoutReplacement(
    supportingCandidates.map((a) => {
      const rel = (a.prog.score - supMin) / supSpan;
      return { item: a.grammar, weight: Math.pow(3.5, rel) };
    }),
    supportingQuota
  );

  const uniqueLabelsDescending = (items: typeof annotated): string => {
    const labelScore = new Map<string, number>();
    for (const a of items) {
      const prev = labelScore.get(a.prog.tierLabel) ?? -Infinity;
      if (a.prog.score > prev) labelScore.set(a.prog.tierLabel, a.prog.score);
    }
    return Array.from(labelScore.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lbl]) => lbl)
      .slice(0, 4)
      .join(', ');
  };

  return {
    advancedGrammar,
    supportingGrammar,
    advancedTierLabel: uniqueLabelsDescending(advancedCandidates),
    supportingTierLabel: uniqueLabelsDescending(supportingCandidates),
    combined: [...advancedGrammar, ...supportingGrammar],
  };
}

/**
 * Infer the learner's overall Taiwanese Mandarin reading proficiency level from
 * their highest active vocabulary and grammar lists so the LLM writes naturally
 * at the right level (without restricting itself strictly to listed words).
 */
export function inferLearnerProficiency(
  words: DeduplicatedWord[],
  grammarList: GrammarTarget[]
): string {
  let maxScore = 0;

  for (const w of words) {
    const active = w.memberships.filter((m) => m.enabled);
    const list = active.length > 0 ? active : w.memberships;
    for (const m of list) {
      const info = getListProgression(m.listId, m.sourceId, m.label);
      if (!info.isLearnedFromReading && info.score > maxScore) {
        maxScore = info.score;
      }
    }
  }

  for (const g of grammarList) {
    if (!g.enabled) continue;
    const info = getListProgression(g.listId ?? '', g.sourceId, g.notes);
    if (!info.isLearnedFromReading && info.score > maxScore) {
      maxScore = info.score;
    }
  }

  if (maxScore === 0) {
    return 'Elementary–Intermediate everyday Taiwanese Mandarin (CEFR A2–B1)';
  }
  if (maxScore < 175) {
    return 'Novice–Elementary Taiwanese Mandarin (CEFR A1 · around Dangdai Book 1 / TOCFL Level 1)';
  }
  if (maxScore < 275) {
    return 'Upper-Elementary Taiwanese Mandarin (CEFR A2 · around Dangdai Book 2 / TOCFL Level 2)';
  }
  if (maxScore < 380) {
    return 'Intermediate Taiwanese Mandarin (CEFR B1 · around Dangdai Book 3 / TOCFL Level 3)';
  }
  if (maxScore < 480) {
    return 'Upper-Intermediate Taiwanese Mandarin (CEFR B2 · around Dangdai Book 4 / TOCFL Level 4)';
  }
  if (maxScore < 590) {
    return 'Advanced Taiwanese Mandarin (CEFR B2–C1 · around Dangdai Book 5 / TOCFL Level 5)';
  }
  return 'High-Advanced / Authentic Discourse Taiwanese Mandarin (CEFR C1 · around Dangdai Book 6)';
}

