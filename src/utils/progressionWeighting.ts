import type { DeduplicatedWord, GrammarTarget } from '../types';

export interface ProgressionInfo {
  score: number;
  tierKey: string;
  tierLabel: string;
  isLearnedFromReading: boolean;
  dangdaiBook?: number;
  dangdaiLesson?: number;
  tocflLevel?: number;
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

export interface ActiveCeilingProfile {
  /** Highest active Dangdai book (1..6), if any Dangdai list is active */
  maxDangdaiBook: number;
  /** Highest active lesson within maxDangdaiBook */
  maxDangdaiLessonInTopBook: number;
  /** Whether the top active Dangdai book still has upcoming disabled lessons */
  hasUpcomingLessonsInTopBook: boolean;
  /** Whether the learner is finished or within 2 lessons of finishing the top active book */
  nearEndOfTopBook: boolean;
  /** Highest active TOCFL level (1..5), if any TOCFL list is active */
  maxTocflLevel: number;
  /** Overall highest curriculum score across active vocab & grammar */
  maxActiveScore: number;
  /** Upper numeric score ceiling allowed for Tier 2 near-term i+1 stretch items */
  stretchUpperScore: number;
  /** Human-readable active proficiency level */
  proficiencyLabel: string;
  /** Human-readable description of the near-term i+1 stretch window */
  nearTermLabel: string;
  /** Explicit prohibition describing levels strictly above the allowed ceiling */
  ceilingWarning: string;
}

export interface ThreeTierVocabPlan {
  /** Tier 1: Primary Active pool (weighted toward newest/most advanced active lessons) */
  primaryActive: WeightedVocabSample;
  /** Tier 2: Near-term next-level i+1 unknown words strictly within the immediate next level */
  nearTermStretch: DeduplicatedWord[];
  /** Tier 3: Separate user-selected Vocabulary Focus boost pool */
  focusBoost: DeduplicatedWord[];
  /** Review/Hard words filtered to stay within the active + near-term ceiling */
  scopedReviewWords: DeduplicatedWord[];
  /** Active proficiency & strict level ceiling metadata */
  ceiling: ActiveCeilingProfile;
}

export interface ThreeTierGrammarPlan {
  /** Tier 1: Primary Active grammar pool (weighted toward newest/most advanced active lessons) */
  primaryActive: WeightedGrammarSample;
  /** Tier 2: Near-term next-level i+1 grammar patterns from the immediate next lessons/book */
  nearTermStretch: GrammarTarget[];
  /** Tier 3: Separate user-selected Grammar Focus boost patterns */
  focusBoost: GrammarTarget[];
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
      dangdaiBook: book,
      dangdaiLesson: lesson,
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
      dangdaiBook: book,
    };
  }

  // 2. TOCFL Levels 1–5: list-tocfl-l{level}
  const tocflList = /^list-tocfl-l(\d+)$/i.exec(listId);
  if (tocflList) {
    const level = Number(tocflList[1]);
    return {
      score: level * 115,
      tierKey: `tocfl-l${level}`,
      tierLabel: `TOCFL Level ${level}`,
      isLearnedFromReading: false,
      tocflLevel: level,
    };
  }

  // 3. Learned from Reading (user's newly acquired reading vocabulary)
  if (sourceId === 'src-learned' || listId === 'list-learned-default') {
    return {
      score: -1,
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
 * Determine a deduplicated word's effective progression score across its enabled lists
 * (or all lists if `useAllMemberships` is true, e.g. when evaluating disabled candidate words).
 * Uses the MINIMUM standard curriculum score so foundational Book 1 words stay classified
 * as foundational rather than crowding out genuinely new higher-book words.
 */
export function getWordProgression(
  word: DeduplicatedWord,
  fallbackTopScore: number,
  useAllMemberships = false
): ProgressionInfo {
  const activeMemberships = word.memberships.filter((m) => m.enabled);
  const candidates =
    !useAllMemberships && activeMemberships.length > 0 ? activeMemberships : word.memberships;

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
      : Math.min(advancedCandidates.length, Math.round(totalBudget * 0.62));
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

  const advancedWords = weightedSampleWithoutReplacement(
    advancedCandidates.map((a) => {
      const rel = (a.prog.score - advMin) / advSpan;
      return { item: a.word, weight: 1 + rel * 1.2 };
    }),
    advancedQuota
  );

  const supScores = supportingCandidates.map((a) => a.prog.score);
  const supMin = supScores.length > 0 ? Math.min(...supScores) : 0;
  const supSpan = Math.max(1, (supScores.length > 0 ? Math.max(...supScores) : 1) - supMin);

  const supportingWords = weightedSampleWithoutReplacement(
    supportingCandidates.map((a) => {
      const rel = (a.prog.score - supMin) / supSpan;
      return { item: a.word, weight: Math.pow(3.5, rel) };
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
 * active books/lessons.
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
 * Compute the learner's active proficiency ceiling and immediate next-level (i+1) window
 * from currently active vocabulary and grammar.
 */
export function computeActiveCeilingProfile(
  activeWords: DeduplicatedWord[],
  allWords: DeduplicatedWord[],
  activeGrammar: GrammarTarget[]
): ActiveCeilingProfile {
  let maxDangdaiBook = 0;
  let maxDangdaiLessonInTopBook = 0;
  let maxTocflLevel = 0;
  let maxActiveScore = 0;

  const inspectInfo = (info: ProgressionInfo) => {
    if (info.isLearnedFromReading) return;
    if (info.score > maxActiveScore) maxActiveScore = info.score;
    if (info.dangdaiBook) {
      const lesson = info.dangdaiLesson ?? 0;
      if (info.dangdaiBook > maxDangdaiBook) {
        maxDangdaiBook = info.dangdaiBook;
        maxDangdaiLessonInTopBook = lesson;
      } else if (info.dangdaiBook === maxDangdaiBook && lesson > maxDangdaiLessonInTopBook) {
        maxDangdaiLessonInTopBook = lesson;
      }
    }
    if (info.tocflLevel && info.tocflLevel > maxTocflLevel) {
      maxTocflLevel = info.tocflLevel;
    }
  };

  for (const w of activeWords) {
    const activeMemberships = w.memberships.filter((m) => m.enabled);
    for (const m of activeMemberships) {
      inspectInfo(getListProgression(m.listId, m.sourceId, m.label));
    }
  }

  for (const g of activeGrammar) {
    if (!g.enabled) continue;
    inspectInfo(getListProgression(g.listId ?? '', g.sourceId, g.notes));
  }

  // Check if the highest active Dangdai book still has upcoming disabled lessons
  let maxLessonExistingInTopBook = maxDangdaiLessonInTopBook;
  if (maxDangdaiBook > 0) {
    for (const w of allWords) {
      for (const m of w.memberships) {
        const info = getListProgression(m.listId, m.sourceId, m.label);
        if (info.dangdaiBook === maxDangdaiBook && (info.dangdaiLesson ?? 0) > maxLessonExistingInTopBook) {
          maxLessonExistingInTopBook = info.dangdaiLesson ?? 0;
        }
      }
    }
  }

  const hasUpcomingLessonsInTopBook =
    maxDangdaiBook > 0 && maxDangdaiLessonInTopBook < maxLessonExistingInTopBook;
  const nearEndOfTopBook =
    maxDangdaiBook > 0 && maxLessonExistingInTopBook - maxDangdaiLessonInTopBook <= 2;

  const proficiencyLabel = inferProficiencyFromScore(maxActiveScore);

  const nearTermParts: string[] = [];
  let stretchUpperScore = maxActiveScore > 0 ? maxActiveScore + 115 : 230;

  if (maxDangdaiBook > 0) {
    if (hasUpcomingLessonsInTopBook) {
      const startL = maxDangdaiLessonInTopBook + 1;
      const endL = Math.min(maxLessonExistingInTopBook, maxDangdaiLessonInTopBook + 4);
      nearTermParts.push(`Dangdai Book ${maxDangdaiBook} Lessons ${startL}–${endL}`);
      stretchUpperScore = Math.max(stretchUpperScore, maxDangdaiBook * 100 + endL);
      if (nearEndOfTopBook && maxDangdaiBook < 6) {
        nearTermParts.push(`early Dangdai Book ${maxDangdaiBook + 1} (Lessons 1–2)`);
        stretchUpperScore = Math.max(stretchUpperScore, (maxDangdaiBook + 1) * 100 + 2);
      }
    } else if (maxDangdaiBook < 6) {
      nearTermParts.push(`Dangdai Book ${maxDangdaiBook + 1} (early Lessons 1–4)`);
      stretchUpperScore = Math.max(stretchUpperScore, (maxDangdaiBook + 1) * 100 + 4);
    } else {
      nearTermParts.push('Dangdai Book 6 / authentic Taiwanese discourse');
      stretchUpperScore = 700;
    }
  }

  if (maxTocflLevel > 0 && maxTocflLevel < 5) {
    nearTermParts.push(`TOCFL Level ${maxTocflLevel + 1}`);
    stretchUpperScore = Math.max(stretchUpperScore, (maxTocflLevel + 1) * 115);
  }

  const nearTermLabel =
    nearTermParts.length > 0 ? nearTermParts.join(' / ') : 'immediate next elementary-intermediate level';

  // Build strict level ceiling warning so e.g. Book 1 never jumps to Book 4–6 / C1 prose
  let ceilingWarning: string;
  if (maxActiveScore === 0 || maxActiveScore < 175) {
    ceilingWarning =
      'STRICT LEVEL CEILING (Novice–Elementary · CEFR A1, max early A2): Keep vocabulary and sentence structures strictly at Dangdai Book 1 to early Book 2 / TOCFL Level 1–2. DO NOT jump to intermediate/advanced Book 3–6 words, four-character literary idioms (成語), classical connectors (如 固然、抑且、致使、不言而喻), or newspaper-level abstract jargon.';
  } else if (maxActiveScore < 275) {
    ceilingWarning =
      'STRICT LEVEL CEILING (Upper-Elementary · CEFR A2, max early B1): Keep vocabulary and grammar strictly within Dangdai Books 1–2 and early Book 3 / TOCFL Levels 1–3. DO NOT jump to Book 4–6 advanced academic vocabulary, classical rhetoric, or C1 formal discourse.';
  } else if (maxActiveScore < 380) {
    ceilingWarning =
      'STRICT LEVEL CEILING (Intermediate · CEFR B1, max early B2): Keep vocabulary and grammar within Dangdai Books 1–3 and early Book 4 / TOCFL Levels 1–4. DO NOT jump to Book 5–6 C1 literary rhetoric, classical constructions, or dense academic/policy prose.';
  } else if (maxActiveScore < 480) {
    ceilingWarning =
      'STRICT LEVEL CEILING (Upper-Intermediate · CEFR B2, max early C1): Keep vocabulary and grammar within Dangdai Books 1–4 and early Book 5 / TOCFL Levels 1–5. Avoid overly archaic classical Book 6 rhetoric unless fitting.';
  } else if (maxActiveScore < 590) {
    ceilingWarning =
      'LEVEL CEILING (Advanced · CEFR B2–C1): Appropriate for Dangdai Books 1–5 and early Book 6 / TOCFL Level 5 natural Taiwanese discourse.';
  } else {
    ceilingWarning =
      'LEVEL CEILING (High-Advanced · CEFR C1): Full authentic Taiwanese Mandarin discourse appropriate for Dangdai Book 6.';
  }

  return {
    maxDangdaiBook,
    maxDangdaiLessonInTopBook,
    hasUpcomingLessonsInTopBook,
    nearEndOfTopBook,
    maxTocflLevel,
    maxActiveScore,
    stretchUpperScore,
    proficiencyLabel,
    nearTermLabel,
    ceilingWarning,
  };
}

/**
 * Check if a disabled list belongs strictly to the immediate near-term next level (Tier 2 i+1).
 */
function isInNearTermStretchWindow(info: ProgressionInfo, ceiling: ActiveCeilingProfile): boolean {
  if (info.isLearnedFromReading) return false;

  if (info.dangdaiBook && ceiling.maxDangdaiBook > 0) {
    const lesson = info.dangdaiLesson ?? 1;
    // Upcoming lessons within the highest active book (next 4 lessons)
    if (
      info.dangdaiBook === ceiling.maxDangdaiBook &&
      lesson > ceiling.maxDangdaiLessonInTopBook &&
      lesson <= ceiling.maxDangdaiLessonInTopBook + 4
    ) {
      return true;
    }
    // Early lessons of the very next book (Lessons 1–4 when top book is done, or 1–2 when <=2 lessons left)
    if (info.dangdaiBook === ceiling.maxDangdaiBook + 1) {
      if (!ceiling.hasUpcomingLessonsInTopBook) {
        return lesson <= 4;
      }
      if (ceiling.nearEndOfTopBook) {
        return lesson <= 2;
      }
    }
    return false;
  }

  if (info.tocflLevel && ceiling.maxTocflLevel > 0) {
    return info.tocflLevel === ceiling.maxTocflLevel + 1;
  }

  // Fallback for custom lists: strictly within (maxActiveScore, stretchUpperScore]
  return info.score > ceiling.maxActiveScore && info.score <= ceiling.stretchUpperScore;
}

/**
 * Build the strict 3-tier vocabulary plan:
 *  - Tier 1: Active pool (main source, weighted toward newest active lessons)
 *  - Tier 2: Near-term next-level i+1 stretch words (strictly immediate next lessons/book)
 *  - Tier 3: Separate user-selected Vocab Focus boost
 * Plus ceiling-scoped Review/Hard words so disabled Book 5/6 words never leak into Book 1.
 */
export function buildThreeTierVocabPlan(params: {
  activeWords: DeduplicatedWord[];
  allWords?: DeduplicatedWord[];
  activeGrammar: GrammarTarget[];
  reviewWords: DeduplicatedWord[];
  priorityVocabWords?: DeduplicatedWord[];
  activeBudget?: number;
  nearTermBudget?: number;
  focusBudget?: number;
}): ThreeTierVocabPlan {
  const {
    activeWords,
    allWords = activeWords,
    activeGrammar,
    reviewWords,
    priorityVocabWords = [],
    activeBudget = 320,
    nearTermBudget = 60,
    focusBudget = 90,
  } = params;

  const ceiling = computeActiveCeilingProfile(activeWords, allWords, activeGrammar);
  const primaryActive = sampleProgressionWeightedVocab(activeWords, activeBudget);
  const focusBoost = sampleProgressionWeightedVocab(priorityVocabWords, focusBudget).combined;

  const activeHanziSet = new Set(activeWords.map((w) => w.hanzi));
  const focusHanziSet = new Set(focusBoost.map((w) => w.hanzi));

  // Tier 2: Disabled words whose membership sits in the immediate near-term next lessons/book
  const nearTermCandidates: { item: DeduplicatedWord; weight: number }[] = [];
  for (const w of allWords) {
    if (w.inActivePool || activeHanziSet.has(w.hanzi) || focusHanziSet.has(w.hanzi)) continue;
    if (isTextbookCharacterName(w)) continue;

    let bestNearTermScore: number | null = null;
    for (const m of w.memberships) {
      if (m.enabled) continue;
      const info = getListProgression(m.listId, m.sourceId, m.label);
      if (isInNearTermStretchWindow(info, ceiling)) {
        if (bestNearTermScore === null || info.score < bestNearTermScore) {
          bestNearTermScore = info.score;
        }
      }
    }

    if (bestNearTermScore !== null) {
      // Slightly prefer the closest next lessons (e.g. Book 2 L01 > L04)
      const distance = Math.max(0, bestNearTermScore - ceiling.maxActiveScore);
      const weight = 1 / (1 + distance / 40);
      nearTermCandidates.push({ item: w, weight });
    }
  }

  const nearTermStretch = weightedSampleWithoutReplacement(nearTermCandidates, nearTermBudget);

  // Scope Review/Hard words so disabled higher-level books (e.g. Book 6 Hard word while studying Book 1)
  // don't accidentally pull the passage above the active ceiling.
  const scopedReviewWords = reviewWords.filter((w) => {
    if (w.inActivePool) return true;
    const prog = getWordProgression(w, ceiling.maxActiveScore, true);
    if (prog.isLearnedFromReading) return true;
    return prog.score <= ceiling.stretchUpperScore;
  });

  return {
    primaryActive,
    nearTermStretch,
    focusBoost,
    scopedReviewWords,
    ceiling,
  };
}

/**
 * Build the strict 3-tier grammar plan:
 *  - Tier 1: Active enabled grammar patterns (weighted toward newest active lessons)
 *  - Tier 2: Near-term next-level i+1 grammar patterns from immediate next lessons/book
 *  - Tier 3: Separate user-selected Grammar Focus boost patterns
 */
export function buildThreeTierGrammarPlan(params: {
  activeGrammar: GrammarTarget[];
  allGrammar?: GrammarTarget[];
  priorityGrammarTargets?: GrammarTarget[];
  ceiling: ActiveCeilingProfile;
  activeBudget?: number;
  nearTermBudget?: number;
  focusBudget?: number;
}): ThreeTierGrammarPlan {
  const {
    activeGrammar,
    allGrammar = activeGrammar,
    priorityGrammarTargets = [],
    ceiling,
    activeBudget = 44,
    nearTermBudget = 12,
    focusBudget = 20,
  } = params;

  const enabledOnly = activeGrammar.filter((g) => g.enabled);
  const primaryActive = sampleProgressionWeightedGrammar(enabledOnly, activeBudget);
  const focusBoost = sampleProgressionWeightedGrammar(priorityGrammarTargets, focusBudget).combined;

  const enabledIdSet = new Set(enabledOnly.map((g) => g.id));
  const focusIdSet = new Set(focusBoost.map((g) => g.id));

  const nearTermCandidates: { item: GrammarTarget; weight: number }[] = [];
  for (const g of allGrammar) {
    if (g.enabled || enabledIdSet.has(g.id) || focusIdSet.has(g.id)) continue;
    const info = getListProgression(g.listId ?? '', g.sourceId, g.notes);
    if (isInNearTermStretchWindow(info, ceiling)) {
      const distance = Math.max(0, info.score - ceiling.maxActiveScore);
      nearTermCandidates.push({ item: g, weight: 1 / (1 + distance / 40) });
    }
  }

  const nearTermStretch = weightedSampleWithoutReplacement(nearTermCandidates, nearTermBudget);

  return {
    primaryActive,
    nearTermStretch,
    focusBoost,
  };
}

function inferProficiencyFromScore(maxScore: number): string {
  if (maxScore === 0) {
    return 'Novice–Elementary everyday Taiwanese Mandarin (CEFR A1–A2)';
  }
  if (maxScore < 175) {
    return 'Novice–Elementary Taiwanese Mandarin (CEFR A1 · Dangdai Book 1 / TOCFL Level 1)';
  }
  if (maxScore < 275) {
    return 'Upper-Elementary Taiwanese Mandarin (CEFR A2 · Dangdai Book 2 / TOCFL Level 2)';
  }
  if (maxScore < 380) {
    return 'Intermediate Taiwanese Mandarin (CEFR B1 · Dangdai Book 3 / TOCFL Level 3)';
  }
  if (maxScore < 480) {
    return 'Upper-Intermediate Taiwanese Mandarin (CEFR B2 · Dangdai Book 4 / TOCFL Level 4)';
  }
  if (maxScore < 590) {
    return 'Advanced Taiwanese Mandarin (CEFR B2–C1 · Dangdai Book 5 / TOCFL Level 5)';
  }
  return 'High-Advanced / Authentic Discourse Taiwanese Mandarin (CEFR C1 · Dangdai Book 6)';
}

/**
 * Infer the learner's overall Taiwanese Mandarin reading proficiency level from
 * their highest active vocabulary and grammar lists.
 */
export function inferLearnerProficiency(
  words: DeduplicatedWord[],
  grammarList: GrammarTarget[]
): string {
  return computeActiveCeilingProfile(words, words, grammarList).proficiencyLabel;
}
