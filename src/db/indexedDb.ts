import { createSeedState, DEFAULT_SETTINGS } from '../data/seedData';
import type { AppStateData, BackupPayload } from '../types';

const DB_NAME = 'lexiread_zh_tw_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'root_state';
const LS_FALLBACK_KEY = 'lexiread_zh_tw_fallback_v1';

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

const LEGACY_SOURCE_NAMES: Record<string, { name: string; description: string }> = {
  '當代中文課程': {
    name: 'My Textbook',
    description: 'Taiwanese Mandarin textbook vocabulary & core grammar targets',
  },
  '華語文能力測驗 TOCFL': {
    name: 'TOCFL',
    description: 'TOCFL Band A high-frequency words (includes intentional overlap to demonstrate deduplication)',
  },
  '閱讀習得': {
    name: 'Learned from Reading',
    description: 'Words marked as Known while reading stories or mastering flashcards',
  },
};

const LEGACY_LIST_NAMES: Record<string, string> = {
  '第一課：臺北日常': 'Ch. 1: Taipei Daily Life',
  '第二課：生活與科技': 'Ch. 2: Life & Tech',
  '閱讀累積詞單': 'Default Reading List',
};

const LEGACY_GRAMMAR_UPDATES: Record<string, { title: string; notes: string }> = {
  'gr-1': {
    title: 'Although ... but ...',
    notes: 'Expresses contrast between two clauses; spoken Taiwanese Mandarin also frequently uses 可是.',
  },
  'gr-2': {
    title: 'Comparison (A 比 B + adj)',
    notes: 'Compares two nouns along a shared quality: A + 比 + B + adjective.',
  },
  'gr-3': {
    title: 'Disposal construction (把 + object + verb + complement)',
    notes: 'Highlights how a specific object is handled or transformed; typically followed by a result or directional complement.',
  },
  'gr-4': {
    title: 'The more ..., the more ...',
    notes: 'Shows that as one action or condition increases, the second state intensifies accordingly.',
  },
};

import { DANGDAI_GROUP_NAME } from '../data/dangdaiLoader';

function hydrateState(raw: Partial<AppStateData> | null | undefined): AppStateData {
  if (!raw || !Array.isArray(raw.sources) || !Array.isArray(raw.lists) || !Array.isArray(raw.entries)) {
    return createSeedState();
  }

  const REMOVED_SOURCE_ID = 'src-textbook';
  const removedListIds = new Set(
    raw.lists.filter((l) => l.sourceId === REMOVED_SOURCE_ID).map((l) => l.id)
  );
  const removedGrammarIds = new Set(
    (Array.isArray(raw.grammar) ? raw.grammar : [])
      .filter((g) => g.sourceId === REMOVED_SOURCE_ID)
      .map((g) => g.id)
  );

  const migratedSources = raw.sources
    .filter((s) => s.id !== REMOVED_SOURCE_ID)
    .map((s) => {
      const mapped = LEGACY_SOURCE_NAMES[s.name];
      let next = mapped ? { ...s, name: mapped.name, description: mapped.description } : s;
      // Automatically group Dangdai Book 1–6 under the nested "Dangdai Textbook" parent tree
      const ddMatch = /^src-dangdai-b(\d+)$/.exec(next.id);
      if (ddMatch) {
        next = {
          ...next,
          name: `Book ${ddMatch[1]}`,
          group: next.group || DANGDAI_GROUP_NAME,
        };
      }
      return next;
    });

  const migratedLists = raw.lists
    .filter((l) => l.sourceId !== REMOVED_SOURCE_ID)
    .map((l) => {
      const mapped = LEGACY_LIST_NAMES[l.name];
      return mapped ? { ...l, name: mapped } : l;
    });

  const migratedEntries = raw.entries.filter((e) => e.sourceId !== REMOVED_SOURCE_ID);

  const migratedGrammar = Array.isArray(raw.grammar)
    ? raw.grammar
        .filter((g) => g.sourceId !== REMOVED_SOURCE_ID)
        .map((g) => {
          const mapped = LEGACY_GRAMMAR_UPDATES[g.id];
          const cleanPattern = g.pattern.replace(/\s*\(\s*\)|\s*（\s*）/g, '').trim();
          let next = cleanPattern !== g.pattern ? { ...g, pattern: cleanPattern } : g;
          if (mapped && /[\u4e00-\u9fff]/.test(next.notes)) {
            next = { ...next, title: mapped.title, notes: mapped.notes };
          }
          return next;
        })
    : [];

  // Migrate legacy single-string priorityVocabTarget / priorityGrammarTarget to multi-select arrays
  const rawSettings = (raw.settings || {}) as Record<string, unknown>;
  const rawVocabTargets: string[] = Array.isArray(rawSettings.priorityVocabTargets)
    ? rawSettings.priorityVocabTargets.map(String)
    : typeof rawSettings.priorityVocabTarget === 'string' && rawSettings.priorityVocabTarget !== 'all'
      ? [rawSettings.priorityVocabTarget]
      : [];

  const rawGrammarTargets: string[] = Array.isArray(rawSettings.priorityGrammarTargets)
    ? rawSettings.priorityGrammarTargets.map(String)
    : typeof rawSettings.priorityGrammarTarget === 'string' && rawSettings.priorityGrammarTarget !== 'all'
      ? [rawSettings.priorityGrammarTarget]
      : [];

  const priorityVocabTargets = rawVocabTargets.filter(
    (t) =>
      t !== `source:${REMOVED_SOURCE_ID}` &&
      !(t.startsWith('list:') && removedListIds.has(t.slice('list:'.length)))
  );
  const priorityGrammarTargets = rawGrammarTargets.filter(
    (t) =>
      t !== `source:${REMOVED_SOURCE_ID}` &&
      !(t.startsWith('list:') && removedListIds.has(t.slice('list:'.length))) &&
      !(t.startsWith('grammar:') && removedGrammarIds.has(t.slice('grammar:'.length)))
  );

  return {
    sources: migratedSources,
    lists: migratedLists,
    entries: migratedEntries,
    grammar: migratedGrammar,
    stories: Array.isArray(raw.stories) ? raw.stories : [],
    adaptations: Array.isArray(raw.adaptations) ? raw.adaptations : [],
    typingStruggleList: Array.isArray(raw.typingStruggleList) ? raw.typingStruggleList : [],
    typingLeaderboard: Array.isArray(raw.typingLeaderboard) ? raw.typingLeaderboard : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(raw.settings || {}),
      priorityVocabTargets,
      priorityGrammarTargets,
    },
  };
}

export async function loadAppState(): Promise<{ state: AppStateData; engine: 'indexeddb' | 'localstorage' }> {
  const db = await openDatabase();
  if (db) {
    try {
      const stored = await new Promise<AppStateData | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result as AppStateData | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (stored) {
        return { state: hydrateState(stored), engine: 'indexeddb' };
      }
      const seeded = createSeedState();
      await saveAppState(seeded);
      return { state: seeded, engine: 'indexeddb' };
    } catch {
      db.close();
    }
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      return { state: hydrateState(JSON.parse(raw)), engine: 'localstorage' };
    }
  } catch {
    // ignore storage errors
  }

  const seeded = createSeedState();
  await saveAppState(seeded);
  return { state: seeded, engine: 'localstorage' };
}

export async function saveAppState(state: AppStateData): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(state, STATE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
      return;
    } catch {
      db.close();
    }
  }

  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function buildBackupPayload(state: AppStateData): BackupPayload {
  return {
    app: 'LexiRead-zh-TW',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: {
      ...state,
      settings: {
        ...state.settings,
        // Never export plaintext LLM API keys into portable JSON backups
        apiKey: '',
      },
    },
  };
}

export function parseBackupPayload(jsonText: string): AppStateData {
  const parsed = JSON.parse(jsonText) as Partial<BackupPayload> & Partial<AppStateData>;
  const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!Array.isArray(candidate.sources) || !Array.isArray(candidate.lists) || !Array.isArray(candidate.entries)) {
    throw new Error('Invalid backup file format: missing sources, lists, or entries.');
  }
  return hydrateState(candidate);
}
