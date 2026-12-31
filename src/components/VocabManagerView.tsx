import { useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderPlus,
  Languages,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { enrichWordsWithAI } from '../services/aiService';
import type {
  AISettings,
  EnrichedWordDraft,
  VocabEntry,
  VocabList,
  VocabSource,
  WordStatus,
} from '../types';
import { speakTaiwaneseMandarin } from '../utils/speech';
import { parseBulkImportText, type VocabPoolIndex } from '../utils/vocabPool';

interface VocabManagerViewProps {
  sources: VocabSource[];
  lists: VocabList[];
  entries: VocabEntry[];
  grammarCount: number;
  activeGrammarCount: number;
  vocabIndex: VocabPoolIndex;
  settings: AISettings;
  onToggleList: (listId: string) => void;
  onToggleSourceAll: (sourceId: string) => void;
  onToggleSourceGroup: (groupName: string) => void;
  onAddSource: (name: string, description: string) => void;
  onAddList: (sourceId: string, name: string) => void;
  onAddWords: (
    listId: string,
    words: {
      hanzi: string;
      zhuyin: string;
      pinyin: string;
      meaning: string;
      pos?: string;
      notes?: string;
    }[]
  ) => { added: number; overlapping: number };
  onUpdateStatusByHanzi: (hanzi: string, status: WordStatus) => void;
  onDeleteEntry: (entryId: string) => void;
  onOpenGrammarPage: () => void;
  onOpenBackupSettings: () => void;
  onNotify: (msg: string) => void;
}

export function VocabManagerView({
  sources,
  lists,
  entries,
  grammarCount,
  activeGrammarCount,
  vocabIndex,
  settings,
  onToggleList,
  onToggleSourceAll,
  onToggleSourceGroup,
  onAddSource,
  onAddList,
  onAddWords,
  onUpdateStatusByHanzi,
  onDeleteEntry,
  onOpenGrammarPage,
  onOpenBackupSettings,
  onNotify,
}: VocabManagerViewProps) {
  const [selectedListFilter, setSelectedListFilter] = useState<'active' | 'all' | string>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinyin, setShowPinyin] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'grp-Dangdai Textbook': true,
    'src-dangdai-b1': true,
    'src-tocfl': true,
    'src-learned': true,
  });

  const toggleNodeExpanded = (key: string) => {
    setExpandedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Smart Import + AI Auto-Fill Modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importListId, setImportListId] = useState(lists[0]?.id ?? '');
  const [importRawText, setImportRawText] = useState(
    '悠遊卡\n鳳梨酥\n高鐵\n滷肉飯\n手搖飲\n捷運'
  );
  const [importStep, setImportStep] = useState<'input' | 'preview'>('input');
  const [importEnriching, setImportEnriching] = useState(false);
  const [importError, setImportError] = useState('');
  const [enrichedDrafts, setEnrichedDrafts] = useState<EnrichedWordDraft[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Add Single Word Modal
  const [showAddWordModal, setShowAddWordModal] = useState(false);
  const [newWordListId, setNewWordListId] = useState(lists[0]?.id ?? '');
  const [newHanzi, setNewHanzi] = useState('');
  const [newZhuyin, setNewZhuyin] = useState('');
  const [newPinyin, setNewPinyin] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newPos, setNewPos] = useState('Noun');
  const [newNotes, setNewNotes] = useState('');
  const [singleEnriching, setSingleEnriching] = useState(false);

  const [showAddSourceForm, setShowAddSourceForm] = useState(false);
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceDesc, setNewSourceDesc] = useState('');

  const [addingListForSource, setAddingListForSource] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');

  const sourceMap = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const listCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      counts.set(e.listId, (counts.get(e.listId) ?? 0) + 1);
    }
    return counts;
  }, [entries]);

  const { groupedSources, standaloneSources } = useMemo(() => {
    const map = new Map<string, VocabSource[]>();
    const standalone: VocabSource[] = [];
    for (const s of sources) {
      if (s.group) {
        const arr = map.get(s.group) ?? [];
        arr.push(s);
        map.set(s.group, arr);
      } else {
        standalone.push(s);
      }
    }
    return {
      groupedSources: Array.from(map.entries()).map(([groupName, items]) => ({ groupName, items })),
      standaloneSources: standalone,
    };
  }, [sources]);

  const existingWordLookup = useMemo(() => {
    const map = new Map<
      string,
      { zhuyin: string; pinyin: string; meaning: string; pos?: string; notes?: string }
    >();
    vocabIndex.byHanzi.forEach((w, hanzi) => {
      map.set(hanzi, {
        zhuyin: w.zhuyin,
        pinyin: w.pinyin,
        meaning: w.meaning,
        pos: w.pos,
        notes: w.notes,
      });
    });
    return map;
  }, [vocabIndex]);

  const displayedWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = Array.from(vocabIndex.byHanzi.values());

    if (selectedListFilter === 'active') {
      list = list.filter((w) => w.inActivePool);
    } else if (selectedListFilter.startsWith('source:')) {
      const sid = selectedListFilter.slice('source:'.length);
      list = list.filter((w) => w.memberships.some((m) => m.sourceId === sid));
    } else if (selectedListFilter !== 'all') {
      list = list.filter((w) => w.memberships.some((m) => m.listId === selectedListFilter));
    }

    if (q) {
      list = list.filter(
        (w) =>
          w.hanzi.includes(q) ||
          w.zhuyin.includes(q) ||
          w.pinyin.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          w.memberships.some((m) => m.label.toLowerCase().includes(q))
      );
    }

    return list;
  }, [vocabIndex, selectedListFilter, searchQuery]);

  const openImportModal = () => {
    setImportListId(lists[0]?.id ?? '');
    setImportStep('input');
    setImportError('');
    setEnrichedDrafts([]);
    setShowImportModal(true);
  };

  const handleImportFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportRawText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleEnrichWithAI = async () => {
    const parsed = parseBulkImportText(importRawText);
    if (parsed.length === 0) {
      setImportError('Paste at least one Traditional Chinese word (one per line, comma-separated, CSV, or JSON).');
      return;
    }
    setImportError('');
    setImportEnriching(true);
    try {
      const drafts = await enrichWordsWithAI(parsed, settings, existingWordLookup);
      setEnrichedDrafts(drafts);
      setImportStep('preview');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'AI enrichment failed. Please try again.');
    } finally {
      setImportEnriching(false);
    }
  };

  const handleDirectImportWithoutAI = () => {
    const parsed = parseBulkImportText(importRawText);
    if (parsed.length === 0) {
      setImportError('No valid vocabulary entries found.');
      return;
    }
    const targetId = importListId || lists[0]?.id;
    if (!targetId) return;
    const res = onAddWords(targetId, parsed);
    setShowImportModal(false);
    onNotify(
      `Imported ${res.added} words${res.overlapping > 0 ? ` (${res.overlapping} overlap across lists and are auto-deduplicated)` : ''}`
    );
  };

  const handleConfirmEnrichedImport = () => {
    const targetId = importListId || lists[0]?.id;
    if (!targetId || enrichedDrafts.length === 0) return;
    const res = onAddWords(
      targetId,
      enrichedDrafts.map((d) => ({
        hanzi: d.hanzi,
        zhuyin: d.zhuyin,
        pinyin: d.pinyin,
        meaning: d.meaning,
        pos: d.pos,
        notes: d.notes,
      }))
    );
    setShowImportModal(false);
    onNotify(
      `Imported ${res.added} AI-enriched words${res.overlapping > 0 ? ` (${res.overlapping} auto-deduplicated across sources)` : ''}`
    );
  };

  const updateDraftField = (idx: number, field: keyof EnrichedWordDraft, value: string) => {
    setEnrichedDrafts((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const removeDraftRow = (idx: number) => {
    setEnrichedDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSingleWordAIAutoFill = async () => {
    if (!newHanzi.trim()) return;
    setSingleEnriching(true);
    try {
      const [result] = await enrichWordsWithAI(
        [{ hanzi: newHanzi.trim(), zhuyin: '', pinyin: '', meaning: '' }],
        settings,
        existingWordLookup
      );
      if (result) {
        if (result.zhuyin) setNewZhuyin(result.zhuyin);
        if (result.pinyin) setNewPinyin(result.pinyin);
        if (result.meaning) setNewMeaning(result.meaning);
        if (result.pos) setNewPos(result.pos);
        if (result.notes) setNewNotes(result.notes);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Auto-fill failed');
    } finally {
      setSingleEnriching(false);
    }
  };

  const handleAddSingleWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHanzi.trim()) return;
    const targetId = newWordListId || lists[0]?.id;
    if (!targetId) return;
    const res = onAddWords(targetId, [
      {
        hanzi: newHanzi.trim(),
        zhuyin: newZhuyin.trim(),
        pinyin: newPinyin.trim(),
        meaning: newMeaning.trim(),
        pos: newPos.trim() || undefined,
        notes: newNotes.trim() || undefined,
      },
    ]);
    setNewHanzi('');
    setNewZhuyin('');
    setNewPinyin('');
    setNewMeaning('');
    setNewNotes('');
    setShowAddWordModal(false);
    onNotify(
      `Added "${newHanzi.trim()}"${res.overlapping > 0 ? ' (linked with overlapping entries automatically)' : ''}`
    );
  };

  const handleCreateSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSourceName.trim()) return;
    onAddSource(newSourceName.trim(), newSourceDesc.trim());
    setNewSourceName('');
    setNewSourceDesc('');
    setShowAddSourceForm(false);
    onNotify(`Created source "${newSourceName.trim()}"`);
  };

  const handleCreateList = (sourceId: string) => {
    if (!newListName.trim()) return;
    onAddList(sourceId, newListName.trim());
    setNewListName('');
    setAddingListForSource(null);
    onNotify(`Added list "${newListName.trim()}"`);
  };

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Vocabulary & Sources</h1>
          <p className="page-subtitle">
            Manage multi-source word lists with automatic deduplication. Paste just Traditional Chinese words and let AI fill in Zhuyin, Pinyin, and English definitions.
          </p>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            id="vocab-open-add-word"
            className="btn btn-sm btn-soft"
            onClick={() => {
              setNewWordListId(lists[0]?.id ?? '');
              setShowAddWordModal(true);
            }}
          >
            <Plus size={15} />
            Add Word
          </button>
          <button
            type="button"
            id="vocab-open-bulk-import"
            className="btn btn-sm btn-primary"
            onClick={openImportModal}
          >
            <Sparkles size={15} />
            Import & AI Auto-Fill
          </button>
          <button type="button" className="btn btn-sm" onClick={onOpenBackupSettings}>
            Export / Backup JSON
          </button>
        </div>
      </div>

      {/* Deduplication Pool Metrics Bar */}
      <div
        className="card card-padded"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Active Known Pool (Deduplicated)</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--accent-jade)', lineHeight: 1.25 }}>
            {vocabIndex.activePoolSet.size}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Unique Traditional Hanzi words</div>
        </div>
        <div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Auto-Deduplicated Overlaps</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.25 }}>
            {vocabIndex.overlapCount}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
            {vocabIndex.activeRawEntryCount} raw entries in active lists
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Review & Hard Queue</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--status-hard)', lineHeight: 1.25 }}>
            {vocabIndex.reviewQueue.length}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
            Hard {vocabIndex.hardWords.length} · Review {vocabIndex.reviewOnlyWords.length}
          </div>
        </div>
        <div
          style={{ cursor: 'pointer' }}
          onClick={onOpenGrammarPage}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onOpenGrammarPage();
          }}
        >
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }} className="row">
            <BookMarked size={13} />
            Active Grammar Patterns →
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.25 }}>
            {activeGrammarCount}{' '}
            <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--ink-muted)' }}>
              / {grammarCount}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--accent-jade)', fontWeight: 500 }}>
            Manage on Grammar page
          </div>
        </div>
      </div>

      {/* Main Split: Sources Tree (left) + Deduplicated Word Table (right) */}
      <div className="two-col-layout" style={{ gridTemplateColumns: '350px minmax(0, 1fr)' }}>
        {/* Left: Multi-Source & Sub-list Toggles */}
        <div className="stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }} className="row">
              <Layers size={16} />
              Sources & Sub-Lists
            </h2>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setShowAddSourceForm((v) => !v)}
            >
              <FolderPlus size={15} />
              New Source
            </button>
          </div>

          {showAddSourceForm && (
            <form className="card card-padded stack" style={{ gap: 10 }} onSubmit={handleCreateSource}>
              <input
                type="text"
                className="input"
                placeholder="Source name (e.g., Contemporary Chinese, Podcast Notes)"
                value={newSourceName}
                onChange={(e) => setNewSourceName(e.target.value)}
                required
              />
              <input
                type="text"
                className="input"
                placeholder="Description (optional)"
                value={newSourceDesc}
                onChange={(e) => setNewSourceDesc(e.target.value)}
              />
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setShowAddSourceForm(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-sm btn-primary">
                  Create Source
                </button>
              </div>
            </form>
          )}

          {/* Nested Textbook Groups (e.g., Dangdai Textbook -> Book 1..6 -> Lessons) */}
          {groupedSources.map(({ groupName, items }) => {
            const grpKey = `grp-${groupName}`;
            const grpExpanded = Boolean(expandedNodes[grpKey]);
            const grpLists = lists.filter((l) => items.some((s) => s.id === l.sourceId));
            const grpEnabledLists = grpLists.filter((l) => l.enabled).length;
            const grpTotalWords = grpLists.reduce((acc, l) => acc + (listCounts.get(l.id) ?? 0), 0);

            return (
              <div key={groupName} className="source-card">
                <div className="source-card-header">
                  <button
                    type="button"
                    onClick={() => toggleNodeExpanded(grpKey)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      textAlign: 'left',
                      padding: 0,
                      flex: 1,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}
                    aria-expanded={grpExpanded}
                  >
                    <span style={{ marginTop: 2, color: 'var(--accent-jade)', flexShrink: 0 }}>
                      {grpExpanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15.5, color: 'var(--accent-jade)' }}>
                        {groupName}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {items.length} books · {grpEnabledLists} / {grpLists.length} chapters active ·{' '}
                        {grpTotalWords.toLocaleString()} words
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={grpEnabledLists > 0}
                    aria-label={`Toggle all chapters in ${groupName}`}
                    className="toggle-switch"
                    title="Enable or disable entire textbook"
                    onClick={() => onToggleSourceGroup(groupName)}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>

                {grpExpanded && (
                  <div>
                    {items.map((book) => {
                      const subLists = lists.filter((l) => l.sourceId === book.id);
                      const enabledCount = subLists.filter((l) => l.enabled).length;
                      const totalWordsInBook = subLists.reduce(
                        (acc, l) => acc + (listCounts.get(l.id) ?? 0),
                        0
                      );
                      const isBookExpanded = Boolean(expandedNodes[book.id]);
                      const isBookSelected = selectedListFilter === `source:${book.id}`;

                      return (
                        <div key={book.id} className="nested-book-block">
                          <div className={`nested-book-row ${isBookSelected ? 'selected-list' : ''}`}>
                            <button
                              type="button"
                              className="tree-expand-btn"
                              onClick={() => toggleNodeExpanded(book.id)}
                              aria-expanded={isBookExpanded}
                              aria-label={`Expand ${book.name}`}
                            >
                              {isBookExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedListFilter(isBookSelected ? 'active' : `source:${book.id}`);
                                setVisibleLimit(60);
                              }}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                textAlign: 'left',
                                padding: 0,
                                flex: 1,
                              }}
                            >
                              <div style={{ fontSize: 14, fontWeight: 700 }}>{book.name}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                {enabledCount} / {subLists.length} chapters active ·{' '}
                                {totalWordsInBook.toLocaleString()} words
                              </div>
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabledCount > 0}
                              aria-label={`Select all ${book.name}`}
                              className="toggle-switch"
                              title={`Toggle all chapters in ${book.name}`}
                              onClick={() => onToggleSourceAll(book.id)}
                            >
                              <span className="toggle-knob" />
                            </button>
                          </div>

                          {isBookExpanded && (
                            <div className="nested-chapter-list">
                              {subLists.map((list) => {
                                const count = listCounts.get(list.id) ?? 0;
                                const isSelected = selectedListFilter === list.id;
                                return (
                                  <div
                                    key={list.id}
                                    className={`sublist-row nested-chapter-row ${isSelected ? 'selected-list' : ''}`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedListFilter(isSelected ? 'active' : list.id);
                                        setVisibleLimit(60);
                                      }}
                                      style={{
                                        border: 'none',
                                        background: 'transparent',
                                        textAlign: 'left',
                                        padding: 0,
                                        flex: 1,
                                      }}
                                    >
                                      <div style={{ fontSize: 13.5, fontWeight: isSelected ? 700 : 500 }}>
                                        {list.name}
                                      </div>
                                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                        {count} words · {list.enabled ? 'Active' : 'Excluded'}
                                      </div>
                                    </button>
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={list.enabled}
                                      aria-label={`Toggle ${book.name} ${list.name}`}
                                      className="toggle-switch"
                                      onClick={() => onToggleList(list.id)}
                                    >
                                      <span className="toggle-knob" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Standalone Sources (TOCFL, My Textbook, Learned from Reading, Custom) */}
          {standaloneSources.map((src) => {
            const subLists = lists.filter((l) => l.sourceId === src.id);
            const enabledCount = subLists.filter((l) => l.enabled).length;
            const totalWordsInSource = subLists.reduce((acc, l) => acc + (listCounts.get(l.id) ?? 0), 0);
            const allEnabled = subLists.length > 0 && enabledCount === subLists.length;
            const someEnabled = enabledCount > 0;
            const isExpanded = Boolean(expandedNodes[src.id]);

            return (
              <div key={src.id} className="source-card">
                <div className="source-card-header">
                  <button
                    type="button"
                    onClick={() => toggleNodeExpanded(src.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      textAlign: 'left',
                      padding: 0,
                      flex: 1,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}
                    aria-expanded={isExpanded}
                  >
                    <span style={{ marginTop: 2, color: 'var(--ink-muted)', flexShrink: 0 }}>
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{src.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {enabledCount} / {subLists.length}{' '}
                        {subLists.length === 1 ? 'list' : 'lists'} active · {totalWordsInSource.toLocaleString()} words
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={someEnabled}
                    aria-label={`Toggle all lists in ${src.name}`}
                    className="toggle-switch"
                    title={allEnabled ? 'Disable all lists in source' : 'Enable all lists in source'}
                    onClick={() => onToggleSourceAll(src.id)}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>

                {isExpanded && (
                  <div>
                    {subLists.map((list) => {
                      const count = listCounts.get(list.id) ?? 0;
                      const isSelected = selectedListFilter === list.id;
                      return (
                        <div
                          key={list.id}
                          className={`sublist-row ${isSelected ? 'selected-list' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedListFilter(isSelected ? 'active' : list.id);
                              setVisibleLimit(60);
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              textAlign: 'left',
                              padding: 0,
                              flex: 1,
                            }}
                          >
                            <div style={{ fontSize: 14, fontWeight: isSelected ? 700 : 500 }}>
                              {list.name}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                              {count} words · {list.enabled ? 'Active in pool' : 'Excluded'}
                            </div>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={list.enabled}
                            aria-label={`Toggle list ${list.name}`}
                            className="toggle-switch"
                            onClick={() => onToggleList(list.id)}
                          >
                            <span className="toggle-knob" />
                          </button>
                        </div>
                      );
                    })}

                    <div style={{ padding: '10px 18px', borderTop: '1px solid var(--border-subtle)' }}>
                      {addingListForSource === src.id ? (
                        <div className="row" style={{ gap: 6 }}>
                          <input
                            type="text"
                            className="input"
                            style={{ padding: '6px 10px' }}
                            placeholder="Chapter or level name…"
                            value={newListName}
                            onChange={(e) => setNewListName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCreateList(src.id);
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleCreateList(src.id)}
                          >
                            Add
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          style={{ paddingLeft: 2, fontSize: 12.5 }}
                          onClick={() => {
                            setAddingListForSource(src.id);
                            setNewListName('');
                          }}
                        >
                          <Plus size={14} />
                          Add Chapter / Level
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Deduplicated Word List */}
        <div className="card">
          <div
            className="row-between"
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${selectedListFilter === 'active' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedListFilter('active');
                  setVisibleLimit(60);
                }}
              >
                Active Pool ({vocabIndex.activePoolSet.size.toLocaleString()})
              </button>
              <button
                type="button"
                className={`segmented-btn ${selectedListFilter === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedListFilter('all');
                  setVisibleLimit(60);
                }}
              >
                All Words ({vocabIndex.byHanzi.size.toLocaleString()})
              </button>
              {selectedListFilter !== 'active' && selectedListFilter !== 'all' && (
                <button type="button" className="segmented-btn active">
                  {selectedListFilter.startsWith('source:')
                    ? sourceMap.get(selectedListFilter.slice('source:'.length))?.name
                    : lists.find((l) => l.id === selectedListFilter)?.name}
                </button>
              )}
            </div>

            <div className="row-wrap" style={{ gap: 8 }}>
              <button
                type="button"
                className={`btn btn-sm ${showPinyin ? 'btn-soft' : ''}`}
                onClick={() => setShowPinyin((v) => !v)}
              >
                <Languages size={14} />
                {showPinyin ? 'Hide Pinyin' : 'Show Pinyin'}
              </button>

              <div style={{ position: 'relative', minWidth: 200 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-muted)',
                  }}
                />
                <input
                  type="search"
                  className="input"
                  style={{ paddingLeft: 32, minHeight: 36 }}
                  placeholder="Search Hanzi, Zhuyin, meaning…"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(60);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="vocab-table-wrap">
            <table className="vocab-table">
              <thead>
                <tr>
                  <th>Traditional</th>
                  <th>Zhuyin{showPinyin ? ' / Pinyin' : ''}</th>
                  <th>Meaning & Notes</th>
                  <th>Sources</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayedWords.slice(0, visibleLimit).map((word) => (
                  <tr key={word.hanzi}>
                    <td className="vocab-hanzi-cell">
                      <div>{word.hanzi}</div>
                      {word.pos && (
                        <div style={{ fontSize: 11, fontFamily: 'var(--font-sans-tc)', fontWeight: 500, color: 'var(--ink-muted)' }}>
                          {word.pos}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--accent-jade)' }}>
                        {word.zhuyin || '—'}
                      </div>
                      {showPinyin && word.pinyin && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{word.pinyin}</div>
                      )}
                    </td>
                    <td>
                      <div>{word.meaning}</div>
                      {word.notes && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {word.notes}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="row-wrap" style={{ gap: 4 }}>
                        {word.memberships.map((m) => (
                          <span
                            key={m.listId}
                            className={`tag ${m.enabled ? 'tag-known' : ''}`}
                            title={m.enabled ? 'List enabled' : 'List disabled'}
                          >
                            {m.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ padding: '4px 8px', width: 'auto', fontSize: 12.5 }}
                        value={word.status}
                        aria-label={`Change status for ${word.hanzi}`}
                        onChange={(e) =>
                          onUpdateStatusByHanzi(word.hanzi, e.target.value as WordStatus)
                        }
                      >
                        <option value="known">Known</option>
                        <option value="review">Review</option>
                        <option value="hard">Hard</option>
                      </select>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => speakTaiwaneseMandarin(word.hanzi, settings.speechRate)}
                          title="Play zh-TW pronunciation"
                        >
                          <Volume2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            word.entryIds.forEach((id) => onDeleteEntry(id));
                            onNotify(`Deleted "${word.hanzi}"`);
                          }}
                          title="Delete word"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {displayedWords.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--ink-muted)' }}>
                      No words match this filter. Enable a list on the left or import new vocabulary.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {displayedWords.length > visibleLimit && (
            <div style={{ padding: 14, textAlign: 'center', borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setVisibleLimit((n) => n + 60)}
              >
                Load More ({(displayedWords.length - visibleLimit).toLocaleString()} remaining)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Smart Bulk Import + AI Auto-Fill Modal */}
      {showImportModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowImportModal(false);
          }}
        >
          <div className="modal-dialog modal-dialog-wide stack" style={{ gap: 14 }}>
            <div className="row-between">
              <div>
                <h2 style={{ margin: 0, fontSize: 19 }}>
                  {importStep === 'input'
                    ? 'Import Vocabulary (AI Auto-Fill Supported)'
                    : `Review AI-Enriched Words (${enrichedDrafts.length})`}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ink-muted)' }}>
                  {importStep === 'input'
                    ? 'Paste just Traditional Chinese words (one per line or comma-separated) and AI will automatically pull Zhuyin, Pinyin, English meaning, and POS.'
                    : 'Review or edit any field below before saving to your word bank.'}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowImportModal(false)}
                aria-label="Close import modal"
              >
                <X size={18} />
              </button>
            </div>

            <div>
              <label htmlFor="bulk-import-target" className="field-label">
                Destination Source & List
              </label>
              <select
                id="bulk-import-target"
                className="select"
                value={importListId}
                onChange={(e) => setImportListId(e.target.value)}
              >
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {sourceMap.get(l.sourceId)?.name ?? 'Source'} · {l.name}
                  </option>
                ))}
              </select>
            </div>

            {importStep === 'input' ? (
              <>
                <div>
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <label htmlFor="bulk-import-text" className="field-label" style={{ margin: 0 }}>
                      Traditional Chinese Word List (or CSV / JSON / pipe-delimited)
                    </label>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <FileText size={14} />
                      Load .txt / .csv / .json
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.csv,.json,text/plain,application/json"
                      style={{ display: 'none' }}
                      onChange={handleImportFileUpload}
                    />
                  </div>
                  <textarea
                    id="bulk-import-text"
                    className="textarea"
                    rows={8}
                    placeholder={'悠遊卡\n鳳梨酥\n高鐵\n滷肉飯\n\n— or paste "word | zhuyin | pinyin | meaning" —'}
                    value={importRawText}
                    onChange={(e) => setImportRawText(e.target.value)}
                  />
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 6 }}>
                    Engine:{' '}
                    <strong>
                      {settings.mode === 'demo' || !settings.apiKey.trim()
                        ? 'Offline Taiwanese Demo Dictionary (add an LLM API key in Settings for unlimited AI word lookup)'
                        : `${settings.mode === 'gemini' ? 'Google Gemini' : 'OpenAI-Compatible'} (${settings.model})`}
                    </strong>
                  </div>
                </div>

                {importError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--status-hard-bg)',
                      color: 'var(--status-hard)',
                      fontSize: 13,
                    }}
                  >
                    {importError}
                  </div>
                )}

                <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={handleDirectImportWithoutAI}
                  >
                    <Upload size={14} />
                    Import As-Is (Skip AI)
                  </button>
                  <div className="row" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShowImportModal(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      id="bulk-import-ai-enrich"
                      className="btn btn-primary"
                      onClick={handleEnrichWithAI}
                      disabled={importEnriching}
                    >
                      {importEnriching ? (
                        <Loader2 size={16} className="spin" />
                      ) : (
                        <Sparkles size={16} />
                      )}
                      {importEnriching ? 'Auto-Filling with AI…' : 'Auto-Fill with AI & Preview'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="vocab-table-wrap" style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 12 }}>
                  <table className="vocab-table">
                    <thead>
                      <tr>
                        <th>Traditional</th>
                        <th>Zhuyin (Primary)</th>
                        <th>Pinyin</th>
                        <th>English Meaning</th>
                        <th>POS</th>
                        <th style={{ width: 42 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {enrichedDrafts.map((row, idx) => (
                        <tr key={`${row.hanzi}-${idx}`}>
                          <td className="vocab-hanzi-cell">
                            <div>{row.hanzi}</div>
                            <span
                              className={`tag ${row.source === 'needs-edit' ? 'tag-review' : 'tag-known'}`}
                              style={{ fontSize: 10.5, marginTop: 3 }}
                            >
                              {row.source === 'ai'
                                ? 'AI Filled'
                                : row.source === 'demo-dict'
                                  ? 'TW Dict'
                                  : row.source === 'provided'
                                    ? 'Provided'
                                    : 'Edit / API'}
                            </span>
                          </td>
                          <td>
                            <input
                              type="text"
                              className="input"
                              style={{ padding: '5px 8px', minWidth: 115 }}
                              value={row.zhuyin}
                              onChange={(e) => updateDraftField(idx, 'zhuyin', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="input"
                              style={{ padding: '5px 8px', minWidth: 100 }}
                              value={row.pinyin}
                              onChange={(e) => updateDraftField(idx, 'pinyin', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="input"
                              style={{ padding: '5px 8px', minWidth: 170 }}
                              value={row.meaning}
                              onChange={(e) => updateDraftField(idx, 'meaning', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="input"
                              style={{ padding: '5px 8px', width: 80 }}
                              value={row.pos ?? ''}
                              onChange={(e) => updateDraftField(idx, 'pos', e.target.value)}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => removeDraftRow(idx)}
                              aria-label={`Remove ${row.hanzi}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="row-between">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setImportStep('input')}
                  >
                    ← Back to Edit List
                  </button>
                  <button
                    type="button"
                    id="bulk-import-submit"
                    className="btn btn-primary"
                    onClick={handleConfirmEnrichedImport}
                    disabled={enrichedDrafts.length === 0}
                  >
                    Save {enrichedDrafts.length} Words to List
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Single Word Modal */}
      {showAddWordModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddWordModal(false);
          }}
        >
          <form className="modal-dialog stack" style={{ gap: 12 }} onSubmit={handleAddSingleWord}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: 19 }}>Add Traditional Chinese Word</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowAddWordModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div>
              <label className="field-label">Target List</label>
              <select
                className="select"
                value={newWordListId}
                onChange={(e) => setNewWordListId(e.target.value)}
              >
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {sourceMap.get(l.sourceId)?.name ?? 'Source'} · {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Traditional Hanzi *</label>
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., 悠遊卡"
                  value={newHanzi}
                  onChange={(e) => setNewHanzi(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  onClick={handleSingleWordAIAutoFill}
                  disabled={singleEnriching || !newHanzi.trim()}
                >
                  {singleEnriching ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  AI Auto-Fill
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label">Zhuyin (Primary)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., ㄧㄡ ㄧㄡˊ ㄎㄚˇ"
                  value={newZhuyin}
                  onChange={(e) => setNewZhuyin(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Pinyin (Optional)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., Yōuyóukǎ"
                  value={newPinyin}
                  onChange={(e) => setNewPinyin(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label">English Meaning</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., EasyCard (Taiwan transit smartcard)"
                  value={newMeaning}
                  onChange={(e) => setNewMeaning(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Part of Speech</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., Noun"
                  value={newPos}
                  onChange={(e) => setNewPos(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="field-label">Notes (Optional)</label>
              <input
                type="text"
                className="input"
                placeholder="e.g., Used on MRT, buses, and convenience stores in Taiwan"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
              />
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowAddWordModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Add Word
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
