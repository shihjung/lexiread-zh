import type { AppStateData, VocabEntry, VocabList } from '../types';

interface TocflPayload {
  version: number;
  lists: { id: string; name: string; enabled: boolean }[];
  /** [listIdx, hanzi, zhuyin, pinyin, meaning, pos, notes] */
  entries: [number, string, string, string, string, string, string][];
}

export const TOCFL_SOURCE_ID = 'src-tocfl';
/** Presence of Level 5 signals the official 5-level TOCFL word list (v2) has been loaded. */
export const TOCFL_FULL_SENTINEL_LIST_ID = 'list-tocfl-l5';

const LEGACY_TOCFL_LIST_IDS = new Set([
  'list-tocfl-n1',
  'list-tocfl-n2',
  'list-tocfl-a1',
  'list-tocfl-a2',
  'list-tocfl-b',
  'list-tocfl-c',
]);

export function hasTocflFullImported(state: AppStateData): boolean {
  return state.lists.some((l) => l.id === TOCFL_FULL_SENTINEL_LIST_ID);
}

export async function fetchTocflDataset(): Promise<{
  lists: VocabList[];
  entries: VocabEntry[];
}> {
  const res = await fetch('/data/tocfl.json?v=2');
  if (!res.ok) {
    throw new Error(`Failed to load TOCFL dataset (${res.status})`);
  }
  const payload = (await res.json()) as TocflPayload;
  const now = Date.now();

  const lists: VocabList[] = payload.lists.map((l, idx) => ({
    id: l.id,
    sourceId: TOCFL_SOURCE_ID,
    name: l.name,
    enabled: l.enabled,
    createdAt: now - (payload.lists.length - idx) * 100,
  }));

  const entries: VocabEntry[] = payload.entries.map((tuple, idx) => {
    const [listIdx, hanzi, zhuyin, pinyin, meaning, pos, notes] = tuple;
    const listMeta = payload.lists[listIdx];
    return {
      id: `e-tocfl-v2-${idx}`,
      sourceId: TOCFL_SOURCE_ID,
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

  return { lists, entries };
}

export function mergeTocflIntoState(
  state: AppStateData,
  dataset: { lists: VocabList[]; entries: VocabEntry[] }
): AppStateData {
  if (hasTocflFullImported(state)) return state;

  const now = Date.now();
  const hasTocflSource = state.sources.some((s) => s.id === TOCFL_SOURCE_ID);
  const nextDescription =
    'Official TOCFL Traditional Chinese word list (Levels 1–5 · 7,719 entries)';

  const nextSources = hasTocflSource
    ? state.sources.map((s) =>
        s.id === TOCFL_SOURCE_ID ? { ...s, description: nextDescription } : s
      )
    : [
        ...state.sources,
        {
          id: TOCFL_SOURCE_ID,
          name: 'TOCFL',
          description: nextDescription,
          createdAt: now,
        },
      ];

  // Preserve review/hard status from any prior TOCFL entries (by hanzi) so the user's flashcard queue is retained
  const preservedStatusByHanzi = new Map<string, 'review' | 'hard'>();
  for (const e of state.entries) {
    if (e.sourceId === TOCFL_SOURCE_ID && (e.status === 'review' || e.status === 'hard')) {
      // If a word was flagged 'hard' anywhere, keep 'hard' over 'review'
      if (preservedStatusByHanzi.get(e.hanzi) !== 'hard') {
        preservedStatusByHanzi.set(e.hanzi, e.status);
      }
    }
  }

  const newListIdSet = new Set(dataset.lists.map((l) => l.id));
  const existingById = new Map(state.lists.map((l) => [l.id, l]));

  // Keep non-TOCFL lists and any custom user-added TOCFL sub-lists; drop legacy character-band lists
  const nonTocflLists = state.lists.filter((l) => l.sourceId !== TOCFL_SOURCE_ID);
  const customTocflLists = state.lists.filter(
    (l) =>
      l.sourceId === TOCFL_SOURCE_ID &&
      !LEGACY_TOCFL_LIST_IDS.has(l.id) &&
      !newListIdSet.has(l.id)
  );
  const customTocflListIds = new Set(customTocflLists.map((l) => l.id));

  const orderedTocflLists: VocabList[] = dataset.lists.map((d) => {
    const prev = existingById.get(d.id);
    return prev ? { ...prev, name: d.name } : d;
  });

  // Drop old built-in TOCFL entries (legacy character lists & old seed lists), keeping custom user TOCFL lists
  const retainedEntries = state.entries.filter(
    (e) => e.sourceId !== TOCFL_SOURCE_ID || customTocflListIds.has(e.listId)
  );

  // Apply preserved review/hard flags on the first matching level appearance of each word
  const appliedPreserved = new Set<string>();
  const enrichedNewEntries: VocabEntry[] = dataset.entries.map((entry) => {
    const savedStatus = preservedStatusByHanzi.get(entry.hanzi);
    if (savedStatus && !appliedPreserved.has(entry.hanzi)) {
      appliedPreserved.add(entry.hanzi);
      return { ...entry, status: savedStatus };
    }
    return entry;
  });

  // Remap existing TOCFL grammar list pointers (list-tocfl-a1 -> list-tocfl-l1, list-tocfl-a2 -> list-tocfl-l2)
  const nextGrammar = state.grammar.map((g) => {
    if (g.listId === 'list-tocfl-a1') return { ...g, listId: 'list-tocfl-l1' };
    if (g.listId === 'list-tocfl-a2') return { ...g, listId: 'list-tocfl-l2' };
    return g;
  });

  // Clean up any stale priority focus targets pointing to removed legacy TOCFL list IDs
  const cleanTargets = (targets: string[]) =>
    targets.filter(
      (t) => !(t.startsWith('list:') && LEGACY_TOCFL_LIST_IDS.has(t.slice('list:'.length)))
    );

  return {
    ...state,
    sources: nextSources,
    lists: [...nonTocflLists, ...orderedTocflLists, ...customTocflLists],
    entries: [...retainedEntries, ...enrichedNewEntries],
    grammar: nextGrammar,
    settings: {
      ...state.settings,
      priorityVocabTargets: cleanTargets(state.settings.priorityVocabTargets),
      priorityGrammarTargets: cleanTargets(state.settings.priorityGrammarTargets),
    },
  };
}
