import { useMemo, useState } from 'react';
import {
  BookMarked,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { enrichGrammarWithAI } from '../services/aiService';
import type {
  AISettings,
  EnrichedGrammarDraft,
  GrammarTarget,
  VocabList,
  VocabSource,
} from '../types';
import { speakTaiwaneseMandarin } from '../utils/speech';
import type { VocabPoolIndex } from '../utils/vocabPool';
import { PriorityFocusSelectors } from './PriorityFocusSelectors';

interface GrammarViewProps {
  sources: VocabSource[];
  lists: VocabList[];
  grammar: GrammarTarget[];
  vocabIndex: VocabPoolIndex;
  settings: AISettings;
  onUpdateSettings: (patch: Partial<AISettings>) => void;
  onToggleGrammar: (grammarId: string) => void;
  onToggleGrammarBySource: (sourceId: string) => void;
  onToggleGrammarByGroup: (groupName: string) => void;
  onToggleGrammarByList: (listId: string) => void;
  onAddGrammarBatch: (items: Omit<GrammarTarget, 'id'>[]) => void;
  onDeleteGrammar: (grammarId: string) => void;
  onNotify: (msg: string) => void;
}

const PAGE_SIZE = 24;

export function GrammarView({
  sources,
  lists,
  grammar,
  vocabIndex,
  settings,
  onUpdateSettings,
  onToggleGrammar,
  onToggleGrammarBySource,
  onToggleGrammarByGroup,
  onToggleGrammarByList,
  onAddGrammarBatch,
  onDeleteGrammar,
  onNotify,
}: GrammarViewProps) {
  const [selectedScope, setSelectedScope] = useState<'all' | string>('all'); // 'all' | 'group:<name>' | 'source:<id>' | 'list:<id>'
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [layoutMode, setLayoutMode] = useState<'cards' | 'compact'>('cards');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'grp-Dangdai Textbook': true,
    'src-dangdai-b1': true,
    'src-textbook': true,
    'src-tocfl': true,
  });

  const toggleNodeExpanded = (key: string) => {
    setExpandedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Add single grammar modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [grSourceId, setGrSourceId] = useState(sources[0]?.id ?? '');
  const [grListId, setGrListId] = useState('');
  const [grPattern, setGrPattern] = useState('');
  const [grTitle, setGrTitle] = useState('');
  const [grNotes, setGrNotes] = useState('');
  const [grExample, setGrExample] = useState('');
  const [grExampleZhuyin, setGrExampleZhuyin] = useState('');
  const [grExampleEnglish, setGrExampleEnglish] = useState('');

  // Bulk AI Grammar Import modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importSourceId, setImportSourceId] = useState(sources[0]?.id ?? '');
  const [importListId, setImportListId] = useState('');
  const [importRawPatterns, setImportRawPatterns] = useState(
    '一⋯⋯就⋯⋯\n除了⋯⋯以外\n連⋯⋯都⋯⋯\n不但⋯⋯而且⋯⋯'
  );
  const [importStep, setImportStep] = useState<'input' | 'preview'>('input');
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');
  const [enrichedDrafts, setEnrichedDrafts] = useState<EnrichedGrammarDraft[]>([]);

  const sourceMap = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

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

  const activeCount = useMemo(() => grammar.filter((g) => g.enabled).length, [grammar]);
  const priorityTargets = settings.priorityGrammarTargets ?? [];

  const filteredGrammar = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return grammar.filter((g) => {
      if (selectedScope.startsWith('group:')) {
        const grp = selectedScope.slice('group:'.length);
        if (sourceMap.get(g.sourceId)?.group !== grp) return false;
      } else if (selectedScope.startsWith('source:')) {
        if (g.sourceId !== selectedScope.slice('source:'.length)) return false;
      } else if (selectedScope.startsWith('list:')) {
        if (g.listId !== selectedScope.slice('list:'.length)) return false;
      }

      if (statusFilter === 'active' && !g.enabled) return false;
      if (statusFilter === 'inactive' && g.enabled) return false;

      if (q) {
        const src = sourceMap.get(g.sourceId);
        const hay = [
          g.pattern,
          g.title,
          g.notes,
          g.example,
          g.exampleEnglish ?? '',
          src?.group ?? '',
          src?.name ?? '',
          g.listId ? listMap.get(g.listId)?.name ?? '' : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [grammar, selectedScope, statusFilter, searchQuery, sourceMap, listMap]);

  const visibleGrammar = filteredGrammar.slice(0, visibleLimit);

  const handleCreateSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grPattern.trim()) return;
    const hints = grPattern
      .replace(/[⋯…+＋\s]+/g, ' ')
      .split(' ')
      .map((h) => h.replace(/字句|形容詞|動詞|名詞/g, '').trim())
      .filter((h) => /[\u4e00-\u9fff]/.test(h));

    onAddGrammarBatch([
      {
        sourceId: grSourceId || sources[0]?.id || '',
        listId: grListId || undefined,
        pattern: grPattern.trim(),
        title: grTitle.trim() || grPattern.trim(),
        notes: grNotes.trim() || 'Taiwanese Mandarin grammar structure',
        example: grExample.trim(),
        exampleZhuyin: grExampleZhuyin.trim() || undefined,
        exampleEnglish: grExampleEnglish.trim() || undefined,
        matchHints: hints.length > 0 ? hints : [grPattern.trim().slice(0, 1)],
        enabled: true,
      },
    ]);
    setGrPattern('');
    setGrTitle('');
    setGrNotes('');
    setGrExample('');
    setGrExampleZhuyin('');
    setGrExampleEnglish('');
    setShowAddModal(false);
    onNotify(`Added grammar pattern "${grPattern.trim()}"`);
  };

  const handleEnrichGrammarImport = async () => {
    const patterns = importRawPatterns
      .split(/[\r\n,，、;；]+/)
      .map((p) => p.replace(/^[\d.)\-•\s]+/, '').trim())
      .filter(Boolean);
    if (patterns.length === 0) {
      setImportError('Enter at least one grammar pattern (e.g., 一⋯⋯就⋯⋯).');
      return;
    }
    setImportError('');
    setImportLoading(true);
    try {
      const drafts = await enrichGrammarWithAI(patterns, settings);
      setEnrichedDrafts(drafts);
      setImportStep('preview');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'AI enrichment failed.');
    } finally {
      setImportLoading(false);
    }
  };

  const handleSaveEnrichedGrammar = () => {
    if (enrichedDrafts.length === 0) return;
    onAddGrammarBatch(
      enrichedDrafts.map((d) => ({
        sourceId: importSourceId || sources[0]?.id || '',
        listId: importListId || undefined,
        pattern: d.pattern,
        title: d.title,
        notes: d.notes,
        example: d.example,
        exampleZhuyin: d.exampleZhuyin || undefined,
        exampleEnglish: d.exampleEnglish || undefined,
        matchHints: d.matchHints,
        enabled: true,
      }))
    );
    setShowImportModal(false);
    setImportStep('input');
    onNotify(`Imported ${enrichedDrafts.length} grammar structures`);
  };

  const isGrammarPrioritized = (g: GrammarTarget) => {
    return (
      priorityTargets.includes(`grammar:${g.id}`) ||
      (g.listId ? priorityTargets.includes(`list:${g.listId}`) : false) ||
      priorityTargets.includes(`source:${g.sourceId}`)
    );
  };

  const toggleStarPriority = (g: GrammarTarget) => {
    const key = `grammar:${g.id}`;
    const has = priorityTargets.includes(key);
    const next = has ? priorityTargets.filter((t) => t !== key) : [...priorityTargets, key];
    onUpdateSettings({ priorityGrammarTargets: next });
    onNotify(
      has
        ? `Removed "${g.pattern}" from Grammar Priority`
        : `Added "${g.pattern}" to Grammar Priority (${next.length} selected)`
    );
  };

  const formatSourceLabel = (sourceId: string, listId?: string) => {
    const src = sourceMap.get(sourceId);
    const base = src
      ? src.group
        ? `${src.group.replace(/\s*Textbook$/i, '')} ${src.name}`
        : src.name
      : 'Custom';
    const listName = listId ? listMap.get(listId)?.name : undefined;
    return listName ? `${base} · ${listName}` : base;
  };

  const subListsForAdd = lists.filter((l) => l.sourceId === grSourceId);
  const subListsForImport = lists.filter((l) => l.sourceId === importSourceId);

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Grammar Library & Targets</h1>
          <p className="page-subtitle">
            Browse Dangdai Books 1–4 and custom grammar in a nested textbook tree. Selected patterns act as positive practice targets—stories always stay natural and native without avoiding unlearned grammar.
          </p>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            id="grammar-open-add"
            className="btn btn-sm btn-soft"
            onClick={() => {
              setGrSourceId(sources[0]?.id ?? '');
              setGrListId('');
              setShowAddModal(true);
            }}
          >
            <Plus size={15} />
            Add Pattern
          </button>
          <button
            type="button"
            id="grammar-open-import"
            className="btn btn-sm btn-primary"
            onClick={() => {
              setImportSourceId(sources[0]?.id ?? '');
              setImportListId('');
              setImportStep('input');
              setImportError('');
              setShowImportModal(true);
            }}
          >
            <Sparkles size={15} />
            Import & AI Auto-Fill
          </button>
        </div>
      </div>

      {/* Top Metrics + Multi-Select Grammar Priority */}
      <div
        className="card card-padded"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(150px, 190px) minmax(150px, 190px) minmax(260px, 1fr)',
          gap: 18,
          alignItems: 'start',
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Active Grammar Pool</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--accent-jade)', lineHeight: 1.25 }}>
            {activeCount}{' '}
            <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--ink-muted)' }}>
              / {grammar.length}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Enabled for story generation</div>
        </div>

        <div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Sources with Grammar</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.25 }}>
            {new Set(grammar.map((g) => g.sourceId)).size}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Nested by textbook & chapter</div>
        </div>

        <div>
          <PriorityFocusSelectors
            sources={sources}
            lists={lists}
            grammar={grammar}
            vocabIndex={vocabIndex}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            idPrefix="grammar-page"
            mode="grammar-only"
          />
        </div>
      </div>

      {/* Main Split: Nested Textbook/Source Tree (Left) + Scalable Grammar Browser (Right) */}
      <div className="two-col-layout" style={{ gridTemplateColumns: '340px minmax(0, 1fr)' }}>
        <aside className="stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }} className="row">
              <BookMarked size={16} />
              Textbook & Source Tree
            </h2>
            {selectedScope !== 'all' && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setSelectedScope('all');
                  setVisibleLimit(PAGE_SIZE);
                }}
              >
                Show All
              </button>
            )}
          </div>

          {/* 3-Level Nested Textbook Groups (e.g., Dangdai Textbook -> Book 1..6 -> Lessons) */}
          {groupedSources.map(({ groupName, items }) => {
            const grpKey = `grp-${groupName}`;
            const grpExpanded = Boolean(expandedNodes[grpKey]);
            const grpGrammar = grammar.filter((g) => items.some((s) => s.id === g.sourceId));
            const grpActive = grpGrammar.filter((g) => g.enabled).length;
            const isScopeGrp = selectedScope === `group:${groupName}`;

            return (
              <div key={groupName} className="source-card">
                <div
                  className="source-card-header"
                  style={{ background: isScopeGrp ? 'var(--accent-jade-soft)' : undefined }}
                >
                  <button
                    type="button"
                    className="tree-expand-btn"
                    onClick={() => toggleNodeExpanded(grpKey)}
                    aria-expanded={grpExpanded}
                    aria-label={`Expand ${groupName}`}
                  >
                    {grpExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedScope(isScopeGrp ? 'all' : `group:${groupName}`);
                      setVisibleLimit(PAGE_SIZE);
                    }}
                    style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, flex: 1 }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 15.5, color: 'var(--accent-jade)' }}>
                      {groupName}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      {items.length} books · {grpActive} / {grpGrammar.length} patterns active
                    </div>
                  </button>
                  {grpGrammar.length > 0 && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={grpActive > 0}
                      aria-label={`Toggle all grammar in ${groupName}`}
                      className="toggle-switch"
                      onClick={() => onToggleGrammarByGroup(groupName)}
                    >
                      <span className="toggle-knob" />
                    </button>
                  )}
                </div>

                {grpExpanded && (
                  <div>
                    {items.map((book) => {
                      const bookGr = grammar.filter((g) => g.sourceId === book.id);
                      const bookActive = bookGr.filter((g) => g.enabled).length;
                      const bookExpanded = Boolean(expandedNodes[book.id]);
                      const isScopeBook = selectedScope === `source:${book.id}`;
                      const bookLists = lists.filter((l) => l.sourceId === book.id);

                      return (
                        <div key={book.id} className="nested-book-block">
                          <div className={`nested-book-row ${isScopeBook ? 'selected-list' : ''}`}>
                            <button
                              type="button"
                              className="tree-expand-btn"
                              onClick={() => toggleNodeExpanded(book.id)}
                              aria-expanded={bookExpanded}
                              aria-label={`Expand ${book.name}`}
                            >
                              {bookExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedScope(isScopeBook ? 'all' : `source:${book.id}`);
                                setVisibleLimit(PAGE_SIZE);
                              }}
                              style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, flex: 1 }}
                            >
                              <div style={{ fontSize: 14, fontWeight: 700 }}>{book.name}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                {bookActive} / {bookGr.length} patterns active
                              </div>
                            </button>
                            {bookGr.length > 0 && (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={bookActive > 0}
                                aria-label={`Select all grammar in ${book.name}`}
                                className="toggle-switch"
                                onClick={() => onToggleGrammarBySource(book.id)}
                              >
                                <span className="toggle-knob" />
                              </button>
                            )}
                          </div>

                          {bookExpanded && (
                            <div className="nested-chapter-list">
                              {bookLists
                                .filter((l) => bookGr.some((g) => g.listId === l.id))
                                .map((list) => {
                                  const listGr = bookGr.filter((g) => g.listId === list.id);
                                  const listSomeOn = listGr.some((g) => g.enabled);
                                  const isScopeList = selectedScope === `list:${list.id}`;
                                  return (
                                    <div
                                      key={list.id}
                                      className={`sublist-row nested-chapter-row ${isScopeList ? 'selected-list' : ''}`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedScope(isScopeList ? 'all' : `list:${list.id}`);
                                          setVisibleLimit(PAGE_SIZE);
                                        }}
                                        style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, flex: 1 }}
                                      >
                                        <div style={{ fontSize: 13.5, fontWeight: isScopeList ? 700 : 500 }}>
                                          {list.name}
                                        </div>
                                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                          {listGr.length} {listGr.length === 1 ? 'pattern' : 'patterns'}
                                        </div>
                                      </button>
                                      <button
                                        type="button"
                                        role="switch"
                                        aria-checked={listSomeOn}
                                        aria-label={`Toggle grammar in ${book.name} ${list.name}`}
                                        className="toggle-switch"
                                        onClick={() => onToggleGrammarByList(list.id)}
                                      >
                                        <span className="toggle-knob" />
                                      </button>
                                    </div>
                                  );
                                })}
                              {bookGr.length === 0 && (
                                <div style={{ padding: '8px 18px 10px 38px', fontSize: 12, color: 'var(--ink-muted)' }}>
                                  No grammar patterns added to {book.name} yet.
                                </div>
                              )}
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

          {/* Standalone Sources */}
          {standaloneSources.map((src) => {
            const srcGrammar = grammar.filter((g) => g.sourceId === src.id);
            const srcLists = lists.filter((l) => l.sourceId === src.id);
            const someOn = srcGrammar.some((g) => g.enabled);
            const isScopeSrc = selectedScope === `source:${src.id}`;
            const isExpanded = Boolean(expandedNodes[src.id]);

            return (
              <div key={src.id} className="source-card">
                <div
                  className="source-card-header"
                  style={{ background: isScopeSrc ? 'var(--accent-jade-soft)' : undefined }}
                >
                  <button
                    type="button"
                    className="tree-expand-btn"
                    onClick={() => toggleNodeExpanded(src.id)}
                    aria-expanded={isExpanded}
                    aria-label={`Expand ${src.name}`}
                  >
                    {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedScope(isScopeSrc ? 'all' : `source:${src.id}`);
                      setVisibleLimit(PAGE_SIZE);
                    }}
                    style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, flex: 1 }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{src.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      {srcGrammar.filter((g) => g.enabled).length} / {srcGrammar.length} patterns active
                    </div>
                  </button>
                  {srcGrammar.length > 0 && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={someOn}
                      aria-label={`Toggle all grammar in ${src.name}`}
                      className="toggle-switch"
                      onClick={() => onToggleGrammarBySource(src.id)}
                    >
                      <span className="toggle-knob" />
                    </button>
                  )}
                </div>

                {isExpanded && srcGrammar.length > 0 && (
                  <div>
                    {srcLists
                      .filter((list) => grammar.some((g) => g.listId === list.id))
                      .map((list) => {
                        const listGr = grammar.filter((g) => g.listId === list.id);
                        const listSomeOn = listGr.some((g) => g.enabled);
                        const isScopeList = selectedScope === `list:${list.id}`;
                        return (
                          <div
                            key={list.id}
                            className={`sublist-row ${isScopeList ? 'selected-list' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedScope(isScopeList ? 'all' : `list:${list.id}`);
                                setVisibleLimit(PAGE_SIZE);
                              }}
                              style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, flex: 1 }}
                            >
                              <div style={{ fontSize: 13.5, fontWeight: isScopeList ? 700 : 500 }}>
                                {list.name}
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                {listGr.length} patterns
                              </div>
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={listSomeOn}
                              aria-label={`Toggle grammar in ${list.name}`}
                              className="toggle-switch"
                              onClick={() => onToggleGrammarByList(list.id)}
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
        </aside>

        {/* Right: Searchable, Scalable Grammar Browser */}
        <section className="card">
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
                className={`segmented-btn ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                All ({filteredGrammar.length})
              </button>
              <button
                type="button"
                className={`segmented-btn ${statusFilter === 'active' ? 'active' : ''}`}
                onClick={() => setStatusFilter('active')}
              >
                Active
              </button>
              <button
                type="button"
                className={`segmented-btn ${statusFilter === 'inactive' ? 'active' : ''}`}
                onClick={() => setStatusFilter('inactive')}
              >
                Inactive
              </button>
            </div>

            <div className="row-wrap" style={{ gap: 8 }}>
              <div className="segmented" role="group" aria-label="Layout view">
                <button
                  type="button"
                  className={`segmented-btn ${layoutMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('cards')}
                  title="Card view"
                >
                  <LayoutGrid size={14} />
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${layoutMode === 'compact' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('compact')}
                  title="Compact table view (best for 100+ patterns)"
                >
                  <List size={14} />
                </button>
              </div>

              <div style={{ position: 'relative', minWidth: 220 }}>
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
                  id="grammar-search-input"
                  className="input"
                  style={{ paddingLeft: 32, minHeight: 36 }}
                  placeholder="Search pattern, title, example…"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(PAGE_SIZE);
                  }}
                />
              </div>
            </div>
          </div>

          {visibleGrammar.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-muted)', fontSize: 14 }}>
              No grammar patterns match this filter. Click &ldquo;Add Pattern&rdquo; or &ldquo;Import & AI Auto-Fill&rdquo; to add grammar structures.
            </div>
          ) : layoutMode === 'compact' ? (
            <div className="vocab-table-wrap">
              <table className="vocab-table">
                <thead>
                  <tr>
                    <th>Pattern</th>
                    <th>Title & Usage</th>
                    <th>Example</th>
                    <th>Source / Chapter</th>
                    <th>Active</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleGrammar.map((g) => {
                    const prioritized = isGrammarPrioritized(g);
                    return (
                      <tr key={g.id}>
                        <td className="vocab-hanzi-cell" style={{ color: 'var(--accent-jade)' }}>
                          <div>{g.pattern}</div>
                          {prioritized && (
                            <span className="tag tag-review" style={{ fontSize: 10.5, marginTop: 3 }}>
                              Priority
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{g.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{g.notes}</div>
                        </td>
                        <td style={{ maxWidth: 280 }}>
                          <div>{g.example || '—'}</div>
                          {g.exampleZhuyin && (
                            <div style={{ fontSize: 11.5, color: 'var(--accent-jade)', marginTop: 2 }}>
                              {g.exampleZhuyin}
                            </div>
                          )}
                          {g.exampleEnglish && (
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 1 }}>
                              {g.exampleEnglish}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="tag">{formatSourceLabel(g.sourceId, g.listId)}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={g.enabled}
                            aria-label={`Toggle ${g.pattern}`}
                            className="toggle-switch"
                            onClick={() => onToggleGrammar(g.id)}
                          >
                            <span className="toggle-knob" />
                          </button>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                            {g.example && (
                              <button
                                type="button"
                                className="btn btn-sm btn-ghost"
                                onClick={() => speakTaiwaneseMandarin(g.example, settings.speechRate)}
                                title="Play example audio"
                              >
                                <Volume2 size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              className={`btn btn-sm ${prioritized ? 'btn-review' : 'btn-ghost'}`}
                              onClick={() => toggleStarPriority(g)}
                              title="Add/remove from Grammar Priority"
                            >
                              <Star size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => onDeleteGrammar(g.id)}
                              title="Delete pattern"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              style={{
                padding: 18,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                gap: 14,
              }}
            >
              {visibleGrammar.map((g) => {
                const prioritized = isGrammarPrioritized(g);
                return (
                  <div
                    key={g.id}
                    style={{
                      padding: '16px 18px',
                      borderRadius: 14,
                      background: g.enabled ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                      border: prioritized
                        ? '1px solid rgba(212, 150, 43, 0.55)'
                        : g.enabled
                          ? '1px solid rgba(27, 101, 87, 0.28)'
                          : '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div className="row-between" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <div className="row-wrap" style={{ gap: 6 }}>
                            <span
                              style={{
                                fontFamily: 'var(--font-serif-tc)',
                                fontSize: 19,
                                fontWeight: 700,
                                color: 'var(--accent-jade)',
                              }}
                            >
                              {g.pattern}
                            </span>
                            {prioritized && <span className="tag tag-review">Priority Focus</span>}
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 3 }}>
                            {g.title}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={g.enabled}
                          aria-label={`Toggle grammar ${g.pattern}`}
                          className="toggle-switch"
                          onClick={() => onToggleGrammar(g.id)}
                        >
                          <span className="toggle-knob" />
                        </button>
                      </div>

                      <p style={{ margin: '8px 0', fontSize: 13, color: 'var(--ink-secondary)' }}>
                        {g.notes}
                      </p>

                      {g.example && (
                        <div
                          style={{
                            padding: '9px 11px',
                            borderRadius: 9,
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 13.5,
                          }}
                        >
                          <div style={{ fontWeight: 500 }}>{g.example}</div>
                          {g.exampleZhuyin && (
                            <div style={{ fontSize: 11.5, color: 'var(--accent-jade)', marginTop: 2 }}>
                              {g.exampleZhuyin}
                            </div>
                          )}
                          {g.exampleEnglish && (
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                              {g.exampleEnglish}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="row-between" style={{ paddingTop: 4 }}>
                      <span className="tag">{formatSourceLabel(g.sourceId, g.listId)}</span>
                      <div className="row" style={{ gap: 4 }}>
                        {g.example && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => speakTaiwaneseMandarin(g.example, settings.speechRate)}
                            title="Play zh-TW example"
                          >
                            <Volume2 size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className={`btn btn-sm ${prioritized ? 'btn-review' : 'btn-ghost'}`}
                          onClick={() => toggleStarPriority(g)}
                          title="Add/remove from Grammar Priority"
                        >
                          <Star size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => onDeleteGrammar(g.id)}
                          title="Delete grammar target"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredGrammar.length > visibleLimit && (
            <div style={{ padding: 16, textAlign: 'center', borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
              >
                Load More ({filteredGrammar.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Add Single Grammar Modal */}
      {showAddModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add Grammar Pattern"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <form className="modal-dialog stack" style={{ gap: 12 }} onSubmit={handleCreateSingle}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: 19 }}>Add Grammar Pattern</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowAddModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label">Textbook / Source</label>
                <select
                  className="select"
                  value={grSourceId}
                  onChange={(e) => {
                    setGrSourceId(e.target.value);
                    setGrListId('');
                  }}
                >
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.group ? `${s.group} · ${s.name}` : s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Chapter / Level (Optional)</label>
                <select
                  className="select"
                  value={grListId}
                  onChange={(e) => setGrListId(e.target.value)}
                >
                  <option value="">General (Whole Book/Source)</option>
                  {subListsForAdd.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label">Pattern *</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., 一⋯⋯就⋯⋯"
                  value={grPattern}
                  onChange={(e) => setGrPattern(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Short Title</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., As soon as ..., then ..."
                  value={grTitle}
                  onChange={(e) => setGrTitle(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="field-label">Usage Notes</label>
              <input
                type="text"
                className="input"
                placeholder="Explain structure and nuances in Taiwanese Mandarin…"
                value={grNotes}
                onChange={(e) => setGrNotes(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Traditional Chinese Example</label>
              <input
                type="text"
                className="input"
                placeholder="e.g., 我一搭上捷運就開始複習今天的字卡。"
                value={grExample}
                onChange={(e) => setGrExample(e.target.value)}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label">Example Zhuyin (Optional)</label>
                <input
                  type="text"
                  className="input"
                  value={grExampleZhuyin}
                  onChange={(e) => setGrExampleZhuyin(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Example English (Optional)</label>
                <input
                  type="text"
                  className="input"
                  value={grExampleEnglish}
                  onChange={(e) => setGrExampleEnglish(e.target.value)}
                />
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowAddModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Pattern
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk AI Grammar Import Modal */}
      {showImportModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Import Grammar Patterns"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowImportModal(false);
          }}
        >
          <div className="modal-dialog modal-dialog-wide stack" style={{ gap: 14 }}>
            <div className="row-between">
              <div>
                <h2 style={{ margin: 0, fontSize: 19 }}>
                  {importStep === 'input'
                    ? 'Bulk Import Grammar Patterns (AI Auto-Fill)'
                    : `Review Enriched Grammar (${enrichedDrafts.length})`}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ink-muted)' }}>
                  Paste a list of Traditional Chinese grammar patterns and let AI generate notes, Taiwanese Mandarin examples, and Zhuyin.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowImportModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="field-label">Assign to Textbook / Source</label>
                <select
                  className="select"
                  value={importSourceId}
                  onChange={(e) => {
                    setImportSourceId(e.target.value);
                    setImportListId('');
                  }}
                >
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.group ? `${s.group} · ${s.name}` : s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Assign to Chapter / Level (Optional)</label>
                <select
                  className="select"
                  value={importListId}
                  onChange={(e) => setImportListId(e.target.value)}
                >
                  <option value="">General (Whole Book/Source)</option>
                  {subListsForImport.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {importStep === 'input' ? (
              <>
                <div>
                  <label htmlFor="grammar-import-textarea" className="field-label">
                    Grammar Patterns (one per line)
                  </label>
                  <textarea
                    id="grammar-import-textarea"
                    className="textarea"
                    rows={6}
                    value={importRawPatterns}
                    onChange={(e) => setImportRawPatterns(e.target.value)}
                  />
                </div>
                {importError && (
                  <div style={{ fontSize: 13, color: 'var(--status-hard)' }}>{importError}</div>
                )}
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowImportModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    id="grammar-import-enrich-btn"
                    className="btn btn-primary"
                    onClick={handleEnrichGrammarImport}
                    disabled={importLoading}
                  >
                    {importLoading ? (
                      <Loader2 size={16} className="spin" />
                    ) : (
                      <Sparkles size={16} />
                    )}
                    {importLoading ? 'Generating Notes & Examples…' : 'Auto-Fill with AI & Preview'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="stack" style={{ maxHeight: 330, overflowY: 'auto', gap: 10 }}>
                  {enrichedDrafts.map((d, idx) => (
                    <div
                      key={`${d.pattern}-${idx}`}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <div className="row-between">
                        <strong style={{ color: 'var(--accent-jade)', fontSize: 16 }}>
                          {d.pattern} — {d.title}
                        </strong>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() =>
                            setEnrichedDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
                        {d.notes}
                      </div>
                      {d.example && (
                        <div style={{ fontSize: 13, marginTop: 6 }}>
                          <strong>Example:</strong> {d.example}
                          {d.exampleEnglish ? ` (${d.exampleEnglish})` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="row-between">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setImportStep('input')}
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    id="grammar-import-save-btn"
                    className="btn btn-primary"
                    onClick={handleSaveEnrichedGrammar}
                    disabled={enrichedDrafts.length === 0}
                  >
                    Save {enrichedDrafts.length} Grammar Patterns
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
