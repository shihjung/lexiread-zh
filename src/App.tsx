import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  Keyboard,
  Languages,
  Layers,
  Settings,
  WalletCards,
  WifiOff,
} from 'lucide-react';
import { FlashcardsView } from './components/FlashcardsView';
import { GrammarView } from './components/GrammarView';
import { ReaderView } from './components/ReaderView';
import { SettingsModal } from './components/SettingsModal';
import { TranslatorView } from './components/TranslatorView';
import { TypingGameView } from './components/TypingGameView';
import { VocabManagerView } from './components/VocabManagerView';
import { createSeedState, LEARNED_LIST_ID, LEARNED_SOURCE_ID } from './data/seedData';
import {
  fetchDangdaiDataset,
  fetchDangdaiGrammarDataset,
  hasDangdaiGrammarImported,
  hasDangdaiImported,
  mergeDangdaiGrammarIntoState,
  mergeDangdaiIntoState,
} from './data/dangdaiLoader';
import {
  fetchTocflDataset,
  hasTocflFullImported,
  mergeTocflIntoState,
} from './data/tocflLoader';
import {
  buildBackupPayload,
  loadAppState,
  parseBackupPayload,
  saveAppState,
} from './db/indexedDb';
import type {
  AdaptedTextItem,
  AISettings,
  AppStateData,
  AppView,
  GrammarTarget,
  StoryItem,
  TypingLeaderboardEntry,
  TypingStruggleItem,
  VocabEntry,
  WordStatus,
} from './types';
import { buildVocabIndex } from './utils/vocabPool';

const NAV_ITEMS: { id: AppView; label: string; shortLabel: string }[] = [
  { id: 'reader', label: 'Reader', shortLabel: 'Reader' },
  { id: 'translator', label: 'Translator', shortLabel: 'Translate' },
  { id: 'typing', label: 'Type', shortLabel: 'Type' },
  { id: 'flashcards', label: 'Flashcards', shortLabel: 'Review' },
  { id: 'vocabulary', label: 'Vocabulary', shortLabel: 'Vocab' },
  { id: 'grammar', label: 'Grammar', shortLabel: 'Grammar' },
];

export default function App() {
  const [state, setState] = useState<AppStateData>(() => createSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [storageEngine, setStorageEngine] = useState<'indexeddb' | 'localstorage'>('indexeddb');
  const [activeView, setActiveView] = useState<AppView>('reader');
  const [showSettings, setShowSettings] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    let active = true;
    loadAppState().then(async ({ state: loaded, engine }) => {
      if (!active) return;
      let nextState = loaded;
      const importedNotes: string[] = [];

      if (!hasDangdaiImported(nextState)) {
        try {
          const dataset = await fetchDangdaiDataset();
          nextState = mergeDangdaiIntoState(nextState, dataset);
          importedNotes.push('Dangdai Books 1–6 vocab (4,951 entries)');
        } catch {
          // Proceed with loaded state if offline before cache populated
        }
      }

      if (!hasDangdaiGrammarImported(nextState)) {
        try {
          const grammarItems = await fetchDangdaiGrammarDataset();
          nextState = mergeDangdaiGrammarIntoState(nextState, grammarItems);
          importedNotes.push(`Dangdai Books 1–6 grammar (${grammarItems.length} patterns)`);
        } catch {
          // Proceed with loaded state if offline before cache populated
        }
      }

      if (!hasTocflFullImported(nextState)) {
        try {
          const tocflDataset = await fetchTocflDataset();
          nextState = mergeTocflIntoState(nextState, tocflDataset);
          importedNotes.push(`TOCFL Levels 1–5 (${tocflDataset.entries.length.toLocaleString()} words)`);
        } catch {
          // Proceed with loaded state if offline before cache populated
        }
      }

      if (!active) return;
      setState(nextState);
      setStorageEngine(engine);
      setHydrated(true);
      if (importedNotes.length > 0) {
        notify(`Imported ${importedNotes.join(' + ')}`);
      }
    });
    return () => {
      active = false;
    };
  }, [notify]);

  // Debounced persist to IndexedDB so toggling chapters with 5,000+ entries stays instant
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void saveAppState(state);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [state, hydrated]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeView]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const vocabIndex = useMemo(
    () => buildVocabIndex(state.sources, state.lists, state.entries),
    [state.sources, state.lists, state.entries]
  );

  const activeGrammarCount = useMemo(
    () => state.grammar.filter((g) => g.enabled).length,
    [state.grammar]
  );

  // ==================== MUTATION HANDLERS ====================

  const handleUpdateSettings = useCallback((patch: Partial<AISettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleToggleList = useCallback(
    (listId: string) => {
      let toggledLabel = '';
      let nextEnabled = true;
      setState((prev) => {
        const lists = prev.lists.map((l) => {
          if (l.id !== listId) return l;
          toggledLabel = l.name;
          nextEnabled = !l.enabled;
          return { ...l, enabled: !l.enabled };
        });
        return { ...prev, lists };
      });
      if (toggledLabel) {
        notify(`List "${toggledLabel}" ${nextEnabled ? 'enabled in' : 'removed from'} active pool`);
      }
    },
    [notify]
  );

  const handleToggleSourceAll = useCallback(
    (sourceId: string) => {
      let srcName = '';
      let turnOn = true;
      setState((prev) => {
        srcName = prev.sources.find((s) => s.id === sourceId)?.name ?? '';
        const sourceLists = prev.lists.filter((l) => l.sourceId === sourceId);
        const allCurrentlyOn = sourceLists.length > 0 && sourceLists.every((l) => l.enabled);
        turnOn = !allCurrentlyOn;
        const lists = prev.lists.map((l) =>
          l.sourceId === sourceId ? { ...l, enabled: turnOn } : l
        );
        return { ...prev, lists };
      });
      if (srcName) {
        notify(`${turnOn ? 'Enabled' : 'Disabled'} all lists in "${srcName}"`);
      }
    },
    [notify]
  );

  const handleAddSource = useCallback((name: string, description: string) => {
    const now = Date.now();
    const newSourceId = `src-${now}`;
    setState((prev) => ({
      ...prev,
      sources: [...prev.sources, { id: newSourceId, name, description, createdAt: now }],
      lists: [
        ...prev.lists,
        {
          id: `list-${now}`,
          sourceId: newSourceId,
          name: 'Default List',
          enabled: true,
          createdAt: now,
        },
      ],
    }));
  }, []);

  const handleAddList = useCallback((sourceId: string, name: string) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      lists: [
        ...prev.lists,
        { id: `list-${now}`, sourceId, name, enabled: true, createdAt: now },
      ],
    }));
  }, []);

  const handleAddWords = useCallback(
    (
      listId: string,
      words: {
        hanzi: string;
        zhuyin: string;
        pinyin: string;
        meaning: string;
        pos?: string;
        notes?: string;
      }[]
    ) => {
      const targetList = state.lists.find((l) => l.id === listId);
      const sourceId = targetList?.sourceId ?? LEARNED_SOURCE_ID;
      const existingHanziInOtherLists = new Set(
        state.entries.filter((e) => e.listId !== listId).map((e) => e.hanzi)
      );
      const existingHanziInSameList = new Set(
        state.entries.filter((e) => e.listId === listId).map((e) => e.hanzi)
      );

      let added = 0;
      let overlapping = 0;
      const now = Date.now();
      const newEntries: VocabEntry[] = [];

      words.forEach((w, idx) => {
        const hanzi = w.hanzi.trim();
        if (!hanzi) return;
        if (existingHanziInSameList.has(hanzi)) return;
        existingHanziInSameList.add(hanzi);
        if (existingHanziInOtherLists.has(hanzi)) {
          overlapping += 1;
        }
        added += 1;
        newEntries.push({
          id: `e-${now}-${idx}`,
          sourceId,
          listId,
          hanzi,
          zhuyin: w.zhuyin,
          pinyin: w.pinyin,
          meaning: w.meaning,
          pos: w.pos,
          notes: w.notes,
          status: 'known',
          createdAt: now,
          updatedAt: now,
        });
      });

      if (newEntries.length > 0) {
        setState((prev) => ({
          ...prev,
          entries: [...newEntries, ...prev.entries],
        }));
      }

      return { added, overlapping };
    },
    [state.lists, state.entries]
  );

  const handleSetWordStatusFromReader = useCallback(
    (
      payload: {
        hanzi: string;
        zhuyin: string;
        pinyin: string;
        meaning: string;
        pos?: string;
      },
      status: WordStatus,
      targetListId?: string
    ) => {
      const now = Date.now();
      const statusText =
        status === 'known' ? 'Known' : status === 'review' ? 'Saved to Review' : 'Flagged as Hard';

      setState((prev) => {
        const hasExisting = prev.entries.some((e) => e.hanzi === payload.hanzi);
        if (hasExisting) {
          const updatedEntries = prev.entries.map((e) =>
            e.hanzi === payload.hanzi
              ? {
                  ...e,
                  status,
                  zhuyin: e.zhuyin || payload.zhuyin,
                  pinyin: e.pinyin || payload.pinyin,
                  meaning: e.meaning || payload.meaning,
                  updatedAt: now,
                }
              : e
          );
          const entryListIds = new Set(
            updatedEntries.filter((e) => e.hanzi === payload.hanzi).map((e) => e.listId)
          );
          const anyEnabled = prev.lists.some((l) => entryListIds.has(l.id) && l.enabled);
          let lists = prev.lists;
          if (status === 'known' && !anyEnabled) {
            const firstId = Array.from(entryListIds)[0];
            lists = prev.lists.map((l) => (l.id === firstId ? { ...l, enabled: true } : l));
          }
          return { ...prev, entries: updatedEntries, lists };
        }

        const destList =
          prev.lists.find((l) => l.id === targetListId) ??
          prev.lists.find((l) => l.id === LEARNED_LIST_ID) ??
          prev.lists[0];
        const destListId = destList?.id ?? LEARNED_LIST_ID;
        const destSourceId = destList?.sourceId ?? LEARNED_SOURCE_ID;

        const newEntry: VocabEntry = {
          id: `e-read-${now}`,
          sourceId: destSourceId,
          listId: destListId,
          hanzi: payload.hanzi,
          zhuyin: payload.zhuyin,
          pinyin: payload.pinyin,
          meaning: payload.meaning,
          pos: payload.pos,
          status,
          createdAt: now,
          updatedAt: now,
        };

        const lists =
          status === 'known'
            ? prev.lists.map((l) => (l.id === destListId ? { ...l, enabled: true } : l))
            : prev.lists;

        return {
          ...prev,
          lists,
          entries: [newEntry, ...prev.entries],
        };
      });

      notify(`"${payload.hanzi}" marked as ${statusText}`);
    },
    [notify]
  );

  const handleUpdateStatusByHanzi = useCallback((hanzi: string, status: WordStatus) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.hanzi === hanzi ? { ...e, status, updatedAt: now } : e
      ),
    }));
  }, []);

  const handleBulkMaster = useCallback((hanziList: string[]) => {
    const targetSet = new Set(hanziList);
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        targetSet.has(e.hanzi) ? { ...e, status: 'known', updatedAt: now } : e
      ),
    }));
  }, []);

  const handleDeleteEntry = useCallback((entryId: string) => {
    setState((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== entryId),
    }));
  }, []);

  // Grammar handlers
  const handleToggleGrammar = useCallback((grammarId: string) => {
    setState((prev) => ({
      ...prev,
      grammar: prev.grammar.map((g) =>
        g.id === grammarId ? { ...g, enabled: !g.enabled } : g
      ),
    }));
  }, []);

  const handleToggleGrammarBySource = useCallback(
    (sourceId: string) => {
      let srcName = '';
      let turnOn = true;
      setState((prev) => {
        srcName = prev.sources.find((s) => s.id === sourceId)?.name ?? '';
        const matching = prev.grammar.filter((g) => g.sourceId === sourceId);
        const allOn = matching.length > 0 && matching.every((g) => g.enabled);
        turnOn = !allOn;
        return {
          ...prev,
          grammar: prev.grammar.map((g) =>
            g.sourceId === sourceId ? { ...g, enabled: turnOn } : g
          ),
        };
      });
      if (srcName) {
        notify(`${turnOn ? 'Enabled' : 'Disabled'} all grammar in "${srcName}"`);
      }
    },
    [notify]
  );

  const handleToggleGrammarByList = useCallback(
    (listId: string) => {
      let listName = '';
      let turnOn = true;
      setState((prev) => {
        listName = prev.lists.find((l) => l.id === listId)?.name ?? '';
        const matching = prev.grammar.filter((g) => g.listId === listId);
        const allOn = matching.length > 0 && matching.every((g) => g.enabled);
        turnOn = !allOn;
        return {
          ...prev,
          grammar: prev.grammar.map((g) =>
            g.listId === listId ? { ...g, enabled: turnOn } : g
          ),
        };
      });
      if (listName) {
        notify(`${turnOn ? 'Enabled' : 'Disabled'} grammar in "${listName}"`);
      }
    },
    [notify]
  );

  const handleToggleSourceGroup = useCallback(
    (groupName: string) => {
      let turnOn = true;
      setState((prev) => {
        const groupSourceIds = new Set(
          prev.sources.filter((s) => s.group === groupName).map((s) => s.id)
        );
        const groupLists = prev.lists.filter((l) => groupSourceIds.has(l.sourceId));
        const allCurrentlyOn = groupLists.length > 0 && groupLists.every((l) => l.enabled);
        turnOn = !allCurrentlyOn;
        return {
          ...prev,
          lists: prev.lists.map((l) =>
            groupSourceIds.has(l.sourceId) ? { ...l, enabled: turnOn } : l
          ),
        };
      });
      notify(`${turnOn ? 'Enabled' : 'Disabled'} all chapters in "${groupName}"`);
    },
    [notify]
  );

  const handleToggleGrammarByGroup = useCallback(
    (groupName: string) => {
      let turnOn = true;
      setState((prev) => {
        const groupSourceIds = new Set(
          prev.sources.filter((s) => s.group === groupName).map((s) => s.id)
        );
        const matching = prev.grammar.filter((g) => groupSourceIds.has(g.sourceId));
        const allOn = matching.length > 0 && matching.every((g) => g.enabled);
        turnOn = !allOn;
        return {
          ...prev,
          grammar: prev.grammar.map((g) =>
            groupSourceIds.has(g.sourceId) ? { ...g, enabled: turnOn } : g
          ),
        };
      });
      notify(`${turnOn ? 'Enabled' : 'Disabled'} all grammar in "${groupName}"`);
    },
    [notify]
  );

  const handleAddGrammarBatch = useCallback((items: Omit<GrammarTarget, 'id'>[]) => {
    const now = Date.now();
    const created: GrammarTarget[] = items.map((item, idx) => ({
      ...item,
      id: `gr-${now}-${idx}`,
    }));
    setState((prev) => ({
      ...prev,
      grammar: [...created, ...prev.grammar],
    }));
  }, []);

  const handleDeleteGrammar = useCallback(
    (grammarId: string) => {
      setState((prev) => ({
        ...prev,
        grammar: prev.grammar.filter((g) => g.id !== grammarId),
        settings: {
          ...prev.settings,
          priorityGrammarTargets: (prev.settings.priorityGrammarTargets ?? []).filter(
            (t) => t !== `grammar:${grammarId}`
          ),
        },
      }));
      notify('Removed grammar pattern');
    },
    [notify]
  );

  const handleAddStory = useCallback((story: StoryItem) => {
    setState((prev) => ({
      ...prev,
      stories: [story, ...prev.stories].slice(0, 30),
    }));
  }, []);

  const handleDeleteStory = useCallback(
    (storyId: string) => {
      setState((prev) => ({
        ...prev,
        stories: prev.stories.filter((s) => s.id !== storyId),
      }));
      notify('Deleted saved story');
    },
    [notify]
  );

  const handleAddAdaptation = useCallback((item: AdaptedTextItem) => {
    setState((prev) => ({
      ...prev,
      adaptations: [item, ...prev.adaptations].slice(0, 20),
    }));
  }, []);

  const handleExportBackup = useCallback(() => {
    const payload = buildBackupPayload(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexiread-zh-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Downloaded full JSON backup');
  }, [state, notify]);

  const handleImportBackup = useCallback(
    (jsonText: string) => {
      const restored = parseBackupPayload(jsonText);
      setState((prev) => ({
        ...restored,
        settings: {
          ...restored.settings,
          apiKey: restored.settings.apiKey.trim() || prev.settings.apiKey,
        },
      }));
      setShowSettings(false);
      notify(`Backup restored (${restored.entries.length} entries, ${restored.grammar.length} grammar, ${restored.stories.length} stories)`);
    },
    [notify]
  );

  const handleResetSeed = useCallback(() => {
    const seeded = createSeedState();
    Promise.all([fetchDangdaiDataset(), fetchDangdaiGrammarDataset(), fetchTocflDataset()])
      .then(([vocabDataset, grammarDataset, tocflDataset]) => {
        let merged = mergeDangdaiIntoState(seeded, vocabDataset);
        merged = mergeDangdaiGrammarIntoState(merged, grammarDataset);
        merged = mergeTocflIntoState(merged, tocflDataset);
        setState(merged);
        setShowSettings(false);
        notify('Reset starter data with Dangdai & full TOCFL lists');
      })
      .catch(() => {
        setState(seeded);
        setShowSettings(false);
        notify('Reset to starter Taiwanese Mandarin dataset');
      });
  }, [notify]);

  const handleUpdateTypingStruggleList = useCallback(
    (updater: (prev: TypingStruggleItem[]) => TypingStruggleItem[]) => {
      setState((prev) => ({
        ...prev,
        typingStruggleList: updater(prev.typingStruggleList),
      }));
    },
    []
  );

  const handleAddTypingLeaderboardEntry = useCallback((entry: TypingLeaderboardEntry) => {
    setState((prev) => ({
      ...prev,
      typingLeaderboard: [entry, ...prev.typingLeaderboard].slice(0, 100),
    }));
  }, []);

  const handleClearTypingLeaderboard = useCallback(() => {
    setState((prev) => ({
      ...prev,
      typingLeaderboard: [],
    }));
  }, []);

  const renderNavIcon = (id: AppView, size = 16) => {
    if (id === 'reader') return <BookOpen size={size} />;
    if (id === 'translator') return <Languages size={size} />;
    if (id === 'typing') return <Keyboard size={size} />;
    if (id === 'flashcards') return <WalletCards size={size} />;
    if (id === 'vocabulary') return <Layers size={size} />;
    return <BookMarked size={size} />;
  };

  return (
    <div className="app-shell">
      {/* Top Editorial Header */}
      <header className="app-header">
        <div className="app-header-inner">
          <a
            href="#top"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('reader');
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              閱
            </span>
            <span className="brand-text">
              <span className="brand-title">LexiRead 中文</span>
              <span className="brand-subtitle">Taiwanese Mandarin Reader</span>
            </span>
          </a>

          {/* Desktop 6-View Navigation */}
          <nav className="desktop-nav" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                id={`nav-desktop-${item.id}`}
                className={`nav-pill ${activeView === item.id ? 'active' : ''}`}
                onClick={() => setActiveView(item.id)}
              >
                {renderNavIcon(item.id)}
                <span>{item.label}</span>
                {item.id === 'typing' && state.typingStruggleList.length > 0 && (
                  <span
                    className="nav-badge"
                    aria-label={`${state.typingStruggleList.length} words on typing struggle list`}
                  >
                    {state.typingStruggleList.length}
                  </span>
                )}
                {item.id === 'flashcards' && vocabIndex.reviewQueue.length > 0 && (
                  <span className="nav-badge" aria-label={`${vocabIndex.reviewQueue.length} words in review queue`}>
                    {vocabIndex.reviewQueue.length}
                  </span>
                )}
                {item.id === 'vocabulary' && (
                  <span className="nav-badge jade" aria-label={`${vocabIndex.activePoolSet.size} active known words`}>
                    {vocabIndex.activePoolSet.size}
                  </span>
                )}
                {item.id === 'grammar' && (
                  <span className="nav-badge jade" aria-label={`${activeGrammarCount} active grammar patterns`}>
                    {activeGrammarCount}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Status & Settings */}
          <div className="header-actions">
            <span className="status-chip" title="Local-first offline PWA">
              {isOnline ? (
                <span className="status-dot" />
              ) : (
                <WifiOff size={13} style={{ color: 'var(--status-review)' }} />
              )}
              <span className="status-chip-text">
                {!isOnline
                  ? 'Offline'
                  : state.settings.mode === 'demo'
                    ? 'Demo Mode'
                    : 'AI Connected'}
              </span>
            </span>
            <button
              type="button"
              id="header-open-settings"
              className="btn btn-sm"
              onClick={() => setShowSettings(true)}
            >
              <Settings size={15} />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="app-main" id="top">
        {activeView === 'reader' && (
          <ReaderView
            sources={state.sources}
            lists={state.lists}
            grammar={state.grammar}
            stories={state.stories}
            vocabIndex={vocabIndex}
            settings={state.settings}
            onUpdateSettings={handleUpdateSettings}
            onToggleSourceAll={handleToggleSourceAll}
            onToggleList={handleToggleList}
            onAddStory={handleAddStory}
            onDeleteStory={handleDeleteStory}
            onSetWordStatus={handleSetWordStatusFromReader}
            onNotify={notify}
          />
        )}

        {activeView === 'translator' && (
          <TranslatorView
            sources={state.sources}
            lists={state.lists}
            grammar={state.grammar}
            adaptations={state.adaptations}
            vocabIndex={vocabIndex}
            settings={state.settings}
            onUpdateSettings={handleUpdateSettings}
            onAddAdaptation={handleAddAdaptation}
            onSetWordStatus={handleSetWordStatusFromReader}
            onNotify={notify}
          />
        )}

        {activeView === 'typing' && (
          <TypingGameView
            sources={state.sources}
            lists={state.lists}
            grammar={state.grammar}
            vocabIndex={vocabIndex}
            settings={state.settings}
            struggleList={state.typingStruggleList}
            leaderboard={state.typingLeaderboard}
            onUpdateSettings={handleUpdateSettings}
            onUpdateStruggleList={handleUpdateTypingStruggleList}
            onAddLeaderboardEntry={handleAddTypingLeaderboardEntry}
            onClearLeaderboard={handleClearTypingLeaderboard}
            onNotify={notify}
          />
        )}

        {activeView === 'flashcards' && (
          <FlashcardsView
            reviewQueue={vocabIndex.reviewQueue}
            speechRate={state.settings.speechRate}
            onUpdateStatusByHanzi={handleUpdateStatusByHanzi}
            onBulkMaster={handleBulkMaster}
            onNotify={notify}
          />
        )}

        {activeView === 'vocabulary' && (
          <VocabManagerView
            sources={state.sources}
            lists={state.lists}
            entries={state.entries}
            grammarCount={state.grammar.length}
            activeGrammarCount={activeGrammarCount}
            vocabIndex={vocabIndex}
            settings={state.settings}
            onToggleList={handleToggleList}
            onToggleSourceAll={handleToggleSourceAll}
            onToggleSourceGroup={handleToggleSourceGroup}
            onAddSource={handleAddSource}
            onAddList={handleAddList}
            onAddWords={handleAddWords}
            onUpdateStatusByHanzi={handleUpdateStatusByHanzi}
            onDeleteEntry={handleDeleteEntry}
            onOpenGrammarPage={() => setActiveView('grammar')}
            onOpenBackupSettings={() => setShowSettings(true)}
            onNotify={notify}
          />
        )}

        {activeView === 'grammar' && (
          <GrammarView
            sources={state.sources}
            lists={state.lists}
            grammar={state.grammar}
            vocabIndex={vocabIndex}
            settings={state.settings}
            onUpdateSettings={handleUpdateSettings}
            onToggleGrammar={handleToggleGrammar}
            onToggleGrammarBySource={handleToggleGrammarBySource}
            onToggleGrammarByGroup={handleToggleGrammarByGroup}
            onToggleGrammarByList={handleToggleGrammarByList}
            onAddGrammarBatch={handleAddGrammarBatch}
            onDeleteGrammar={handleDeleteGrammar}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Bottom 5-Tab Navigation */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            id={`nav-mobile-${item.id}`}
            className={`mobile-nav-btn ${activeView === item.id ? 'active' : ''}`}
            onClick={() => setActiveView(item.id)}
          >
            {renderNavIcon(item.id, 19)}
            <span>{item.shortLabel}</span>
            {item.id === 'flashcards' && vocabIndex.reviewQueue.length > 0 && (
              <span className="mobile-nav-badge">{vocabIndex.reviewQueue.length}</span>
            )}
          </button>
        ))}
      </nav>

      {/* Settings & Backup Modal */}
      {showSettings && (
        <SettingsModal
          settings={state.settings}
          storageEngine={storageEngine}
          onUpdateSettings={handleUpdateSettings}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onResetSeed={handleResetSeed}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Immediate Feedback Toast */}
      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <CheckCircle2 size={16} style={{ color: '#7ee0c6', flexShrink: 0 }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
