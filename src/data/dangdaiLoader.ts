import type { AppStateData, GrammarTarget, VocabEntry, VocabList, VocabSource } from '../types';

interface DangdaiPayload {
  version: number;
  sources: { book: number; id: string; name: string; description: string }[];
  lists: { id: string; sourceId: string; name: string; book: number; lesson: number }[];
  /** [listIdx, hanzi, zhuyin, pinyin, meaning, pos, notes] */
  entries: [number, string, string, string, string, string, string][];
}

interface DangdaiGrammarPayload {
  version: number;
  items: {
    book: number;
    lesson: number;
    pattern: string;
    title: string;
    notes: string;
    example: string;
    exampleZhuyin?: string;
    exampleEnglish?: string;
    matchHints: string[];
  }[];
}

export const DANGDAI_GROUP_NAME = 'Dangdai Textbook';
export const DANGDAI_SENTINEL_SOURCE_ID = 'src-dangdai-b1';
export const DANGDAI_GRAMMAR_SENTINEL_ID = 'gr-dd-full-b6-l01-0';

const LEGACY_PLACEHOLDER_GRAMMAR_IDS = new Set([
  'gr-dd-b1l01-1',
  'gr-dd-b1l01-2',
  'gr-dd-b1l02-1',
  'gr-dd-b1l03-1',
]);

export function hasDangdaiImported(state: AppStateData): boolean {
  return state.sources.some((s) => s.id === DANGDAI_SENTINEL_SOURCE_ID);
}

export function hasDangdaiGrammarImported(state: AppStateData): boolean {
  return state.grammar.some((g) => g.id === DANGDAI_GRAMMAR_SENTINEL_ID);
}

export async function fetchDangdaiDataset(): Promise<{
  sources: VocabSource[];
  lists: VocabList[];
  entries: VocabEntry[];
}> {
  const res = await fetch('/data/dangdai.json');
  if (!res.ok) {
    throw new Error(`Failed to load Dangdai textbook dataset (${res.status})`);
  }
  const payload = (await res.json()) as DangdaiPayload;
  const now = Date.now();

  const sources: VocabSource[] = payload.sources.map((s, idx) => ({
    id: s.id,
    name: `Book ${s.book}`,
    description: s.description,
    group: DANGDAI_GROUP_NAME,
    createdAt: now - (payload.sources.length - idx) * 1000,
  }));

  const lists: VocabList[] = payload.lists.map((l, idx) => ({
    id: l.id,
    sourceId: l.sourceId,
    name: l.name,
    enabled: l.book === 1 && l.lesson <= 2,
    createdAt: now - (payload.lists.length - idx) * 100,
  }));

  const entries: VocabEntry[] = payload.entries.map((tuple, idx) => {
    const [listIdx, hanzi, zhuyin, pinyin, meaning, pos, notes] = tuple;
    const listMeta = payload.lists[listIdx];
    return {
      id: `e-dd-${idx}`,
      sourceId: listMeta.sourceId,
      listId: listMeta.id,
      hanzi,
      zhuyin,
      pinyin,
      meaning,
      pos: pos || undefined,
      notes: notes || undefined,
      status: 'known',
      createdAt: now,
      updatedAt: now,
    };
  });

  return { sources, lists, entries };
}

export async function fetchDangdaiGrammarDataset(): Promise<GrammarTarget[]> {
  const res = await fetch('/data/dangdai-grammar.json?v=2');
  if (!res.ok) {
    throw new Error(`Failed to load Dangdai grammar dataset (${res.status})`);
  }
  const payload = (await res.json()) as DangdaiGrammarPayload;

  const perLessonCounter = new Map<string, number>();
  return payload.items.map((item) => {
    const key = `b${item.book}-l${String(item.lesson).padStart(2, '0')}`;
    const idx = perLessonCounter.get(key) ?? 0;
    perLessonCounter.set(key, idx + 1);
    return {
      id: `gr-dd-full-${key}-${idx}`,
      sourceId: `src-dangdai-b${item.book}`,
      listId: `list-dangdai-${key}`,
      pattern: item.pattern,
      title: item.title,
      notes: item.notes,
      example: item.example,
      exampleZhuyin: item.exampleZhuyin || undefined,
      exampleEnglish: item.exampleEnglish || undefined,
      matchHints: item.matchHints ?? [],
      // Enable Book 1 Lessons 01–02 by default to match default vocab lessons
      enabled: item.book === 1 && item.lesson <= 2,
    };
  });
}

export function mergeDangdaiIntoState(
  state: AppStateData,
  dataset: {
    sources: VocabSource[];
    lists: VocabList[];
    entries: VocabEntry[];
  }
): AppStateData {
  if (hasDangdaiImported(state)) return state;

  const existingSourceIds = new Set(state.sources.map((s) => s.id));
  const existingListIds = new Set(state.lists.map((l) => l.id));

  const newSources = dataset.sources.filter((s) => !existingSourceIds.has(s.id));
  const newLists = dataset.lists.filter((l) => !existingListIds.has(l.id));

  return {
    ...state,
    sources: [...newSources, ...state.sources],
    lists: [...newLists, ...state.lists],
    entries: [...state.entries, ...dataset.entries],
  };
}

export function mergeDangdaiGrammarIntoState(
  state: AppStateData,
  dangdaiGrammar: GrammarTarget[]
): AppStateData {
  if (hasDangdaiGrammarImported(state)) return state;

  // Replace earlier 4 placeholder Book 1 grammar items while preserving user-toggled Books 1–4 items
  const cleanedExisting = state.grammar.filter((g) => !LEGACY_PLACEHOLDER_GRAMMAR_IDS.has(g.id));
  const existingIds = new Set(cleanedExisting.map((g) => g.id));
  const additions = dangdaiGrammar.filter((g) => !existingIds.has(g.id));

  // Keep Dangdai Books 1–6 grouped in book/lesson order ahead of non-Dangdai grammar
  const existingDangdai = cleanedExisting.filter((g) => g.id.startsWith('gr-dd-full-'));
  const existingOther = cleanedExisting.filter((g) => !g.id.startsWith('gr-dd-full-'));

  // Clean up any stale placeholder priority references
  const cleanedPriorityGrammar = (state.settings.priorityGrammarTargets ?? []).filter((t) => {
    if (!t.startsWith('grammar:')) return true;
    return !LEGACY_PLACEHOLDER_GRAMMAR_IDS.has(t.slice('grammar:'.length));
  });

  return {
    ...state,
    grammar: [...existingDangdai, ...additions, ...existingOther],
    settings: {
      ...state.settings,
      priorityGrammarTargets: cleanedPriorityGrammar,
    },
  };
}
