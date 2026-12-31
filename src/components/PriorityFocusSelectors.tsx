import { useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Minus,
  Sparkles,
  X,
} from 'lucide-react';
import type { AISettings, GrammarTarget, VocabList, VocabSource } from '../types';
import {
  resolvePriorityGrammar,
  resolvePriorityVocab,
  type VocabPoolIndex,
} from '../utils/vocabPool';

interface PriorityFocusSelectorsProps {
  sources: VocabSource[];
  lists: VocabList[];
  grammar: GrammarTarget[];
  vocabIndex: VocabPoolIndex;
  settings: AISettings;
  onUpdateSettings: (patch: Partial<AISettings>) => void;
  idPrefix: string;
  /** Optional: render only 'grammar' selector (used on Grammar page header) */
  mode?: 'both' | 'grammar-only';
}

const EMPTY_TARGETS: string[] = [];

function groupSources(sources: VocabSource[]): {
  groups: { groupName: string; sources: VocabSource[] }[];
  standalone: VocabSource[];
} {
  const groupMap = new Map<string, VocabSource[]>();
  const standalone: VocabSource[] = [];
  for (const s of sources) {
    if (s.group) {
      const arr = groupMap.get(s.group) ?? [];
      arr.push(s);
      groupMap.set(s.group, arr);
    } else {
      standalone.push(s);
    }
  }
  const groups = Array.from(groupMap.entries()).map(([groupName, grpSources]) => ({
    groupName,
    sources: grpSources,
  }));
  return { groups, standalone };
}

function TriCheck({ state }: { state: 'checked' | 'indeterminate' | 'unchecked' }) {
  return (
    <span className={`tree-checkbox ${state}`} aria-hidden="true">
      {state === 'checked' && <Check size={11} strokeWidth={3} />}
      {state === 'indeterminate' && <Minus size={11} strokeWidth={3} />}
    </span>
  );
}

export function PriorityFocusSelectors({
  sources,
  lists,
  grammar,
  vocabIndex,
  settings,
  onUpdateSettings,
  idPrefix,
  mode = 'both',
}: PriorityFocusSelectorsProps) {
  const [vocabOpen, setVocabOpen] = useState(false);
  const [grammarOpen, setGrammarOpen] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'v-grp-Dangdai Textbook': true,
    'v-src-src-dangdai-b1': true,
    'g-grp-Dangdai Textbook': true,
    'g-src-src-dangdai-b1': true,
    'g-src-src-textbook': true,
  });

  const toggleExpand = (key: string) => {
    setExpandedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const { groups, standalone } = useMemo(() => groupSources(sources), [sources]);
  const activeGrammar = useMemo(() => grammar.filter((g) => g.enabled), [grammar]);

  const vocabTargets = settings.priorityVocabTargets ?? EMPTY_TARGETS;
  const grammarTargets = settings.priorityGrammarTargets ?? EMPTY_TARGETS;

  const resolvedVocab = useMemo(
    () => resolvePriorityVocab(vocabTargets, vocabIndex, sources, lists),
    [vocabTargets, vocabIndex, sources, lists]
  );

  const resolvedGrammar = useMemo(
    () => resolvePriorityGrammar(grammarTargets, grammar, sources, lists),
    [grammarTargets, grammar, sources, lists]
  );

  // ==================== VOCAB MULTI-SELECT LOGIC ====================

  const getVocabSourceState = (sourceId: string): 'checked' | 'indeterminate' | 'unchecked' => {
    const srcLists = lists.filter((l) => l.sourceId === sourceId && l.enabled);
    if (vocabTargets.includes(`source:${sourceId}`)) return 'checked';
    const selectedChildren = srcLists.filter((l) => vocabTargets.includes(`list:${l.id}`));
    if (srcLists.length > 0 && selectedChildren.length === srcLists.length) return 'checked';
    if (selectedChildren.length > 0) return 'indeterminate';
    return 'unchecked';
  };

  const getVocabGroupState = (grpSources: VocabSource[]): 'checked' | 'indeterminate' | 'unchecked' => {
    const activeSources = grpSources.filter((s) =>
      lists.some((l) => l.sourceId === s.id && l.enabled)
    );
    if (activeSources.length === 0) return 'unchecked';
    const states = activeSources.map((s) => getVocabSourceState(s.id));
    if (states.every((st) => st === 'checked')) return 'checked';
    if (states.some((st) => st !== 'unchecked')) return 'indeterminate';
    return 'unchecked';
  };

  const toggleVocabGroup = (grpSources: VocabSource[]) => {
    const activeSources = grpSources.filter((s) =>
      lists.some((l) => l.sourceId === s.id && l.enabled)
    );
    if (activeSources.length === 0) return;
    const state = getVocabGroupState(grpSources);
    const activeSrcIds = new Set(activeSources.map((s) => s.id));
    const childListIds = new Set(
      lists.filter((l) => activeSrcIds.has(l.sourceId)).map((l) => `list:${l.id}`)
    );
    let next = vocabTargets.filter(
      (t) => !childListIds.has(t) && !activeSources.some((s) => t === `source:${s.id}`)
    );
    if (state !== 'checked') {
      next = [...next, ...activeSources.map((s) => `source:${s.id}`)];
    }
    onUpdateSettings({ priorityVocabTargets: next });
  };

  const toggleVocabSource = (sourceId: string) => {
    const srcLists = lists.filter((l) => l.sourceId === sourceId && l.enabled);
    if (srcLists.length === 0) return;
    const state = getVocabSourceState(sourceId);
    const childKeys = new Set(srcLists.map((l) => `list:${l.id}`));
    let next = vocabTargets.filter((t) => t !== `source:${sourceId}` && !childKeys.has(t));
    if (state !== 'checked') {
      next = [...next, `source:${sourceId}`];
    }
    onUpdateSettings({ priorityVocabTargets: next });
  };

  const toggleVocabList = (list: VocabList) => {
    const sourceKey = `source:${list.sourceId}`;
    const listKey = `list:${list.id}`;
    const siblingActive = lists.filter((l) => l.sourceId === list.sourceId && l.enabled);

    if (vocabTargets.includes(sourceKey)) {
      // Unchecking one chapter from a fully-selected book splits into the remaining chapters
      const remaining = siblingActive
        .filter((l) => l.id !== list.id)
        .map((l) => `list:${l.id}`);
      const next = [...vocabTargets.filter((t) => t !== sourceKey), ...remaining];
      onUpdateSettings({ priorityVocabTargets: next });
      return;
    }

    if (vocabTargets.includes(listKey)) {
      onUpdateSettings({ priorityVocabTargets: vocabTargets.filter((t) => t !== listKey) });
    } else {
      const nextWithList = [...vocabTargets, listKey];
      // Collapse into whole source if all active chapters in this book are now checked
      const allSelected =
        siblingActive.length > 0 &&
        siblingActive.every((l) => nextWithList.includes(`list:${l.id}`));
      if (allSelected) {
        const siblingKeys = new Set(siblingActive.map((l) => `list:${l.id}`));
        const collapsed = [
          ...nextWithList.filter((t) => !siblingKeys.has(t)),
          sourceKey,
        ];
        onUpdateSettings({ priorityVocabTargets: collapsed });
      } else {
        onUpdateSettings({ priorityVocabTargets: nextWithList });
      }
    }
  };

  // ==================== GRAMMAR MULTI-SELECT LOGIC ====================

  const getGrammarListState = (listId: string): 'checked' | 'indeterminate' | 'unchecked' => {
    const list = lists.find((l) => l.id === listId);
    if (list && grammarTargets.includes(`source:${list.sourceId}`)) return 'checked';
    if (grammarTargets.includes(`list:${listId}`)) return 'checked';
    const items = activeGrammar.filter((g) => g.listId === listId);
    if (items.length === 0) return 'unchecked';
    const selected = items.filter((g) => grammarTargets.includes(`grammar:${g.id}`));
    if (selected.length === items.length) return 'checked';
    if (selected.length > 0) return 'indeterminate';
    return 'unchecked';
  };

  const getGrammarSourceState = (sourceId: string): 'checked' | 'indeterminate' | 'unchecked' => {
    if (grammarTargets.includes(`source:${sourceId}`)) return 'checked';
    const items = activeGrammar.filter((g) => g.sourceId === sourceId);
    if (items.length === 0) return 'unchecked';
    const selectedCount = items.filter(
      (g) =>
        grammarTargets.includes(`grammar:${g.id}`) ||
        (g.listId ? grammarTargets.includes(`list:${g.listId}`) : false)
    ).length;
    if (selectedCount === items.length) return 'checked';
    if (selectedCount > 0) return 'indeterminate';
    return 'unchecked';
  };

  const getGrammarGroupState = (grpSources: VocabSource[]): 'checked' | 'indeterminate' | 'unchecked' => {
    const withGrammar = grpSources.filter((s) => activeGrammar.some((g) => g.sourceId === s.id));
    if (withGrammar.length === 0) return 'unchecked';
    const states = withGrammar.map((s) => getGrammarSourceState(s.id));
    if (states.every((st) => st === 'checked')) return 'checked';
    if (states.some((st) => st !== 'unchecked')) return 'indeterminate';
    return 'unchecked';
  };

  const toggleGrammarGroup = (grpSources: VocabSource[]) => {
    const withGrammar = grpSources.filter((s) => activeGrammar.some((g) => g.sourceId === s.id));
    if (withGrammar.length === 0) return;
    const state = getGrammarGroupState(grpSources);
    const srcIds = new Set(withGrammar.map((s) => s.id));
    const listKeys = new Set(
      lists.filter((l) => srcIds.has(l.sourceId)).map((l) => `list:${l.id}`)
    );
    const grKeys = new Set(
      grammar.filter((g) => srcIds.has(g.sourceId)).map((g) => `grammar:${g.id}`)
    );
    let next = grammarTargets.filter(
      (t) => !listKeys.has(t) && !grKeys.has(t) && !withGrammar.some((s) => t === `source:${s.id}`)
    );
    if (state !== 'checked') {
      next = [...next, ...withGrammar.map((s) => `source:${s.id}`)];
    }
    onUpdateSettings({ priorityGrammarTargets: next });
  };

  const toggleGrammarSource = (sourceId: string) => {
    const items = activeGrammar.filter((g) => g.sourceId === sourceId);
    if (items.length === 0) return;
    const state = getGrammarSourceState(sourceId);
    const listKeys = new Set(
      lists.filter((l) => l.sourceId === sourceId).map((l) => `list:${l.id}`)
    );
    const grKeys = new Set(items.map((g) => `grammar:${g.id}`));
    let next = grammarTargets.filter(
      (t) => t !== `source:${sourceId}` && !listKeys.has(t) && !grKeys.has(t)
    );
    if (state !== 'checked') {
      next = [...next, `source:${sourceId}`];
    }
    onUpdateSettings({ priorityGrammarTargets: next });
  };

  const toggleGrammarList = (list: VocabList) => {
    const sourceKey = `source:${list.sourceId}`;
    const listKey = `list:${list.id}`;
    const items = activeGrammar.filter((g) => g.listId === list.id);
    if (items.length === 0) return;
    const itemKeys = new Set(items.map((g) => `grammar:${g.id}`));

    if (grammarTargets.includes(sourceKey)) {
      // Split source into remaining active patterns outside this list
      const otherItems = activeGrammar
        .filter((g) => g.sourceId === list.sourceId && g.listId !== list.id)
        .map((g) => `grammar:${g.id}`);
      const next = [...grammarTargets.filter((t) => t !== sourceKey), ...otherItems];
      onUpdateSettings({ priorityGrammarTargets: next });
      return;
    }

    const state = getGrammarListState(list.id);
    let next = grammarTargets.filter((t) => t !== listKey && !itemKeys.has(t));
    if (state !== 'checked') {
      next = [...next, listKey];
    }
    onUpdateSettings({ priorityGrammarTargets: next });
  };

  const toggleGrammarItem = (g: GrammarTarget) => {
    const sourceKey = `source:${g.sourceId}`;
    const listKey = g.listId ? `list:${g.listId}` : '';
    const itemKey = `grammar:${g.id}`;

    if (grammarTargets.includes(sourceKey)) {
      const others = activeGrammar
        .filter((x) => x.sourceId === g.sourceId && x.id !== g.id)
        .map((x) => `grammar:${x.id}`);
      onUpdateSettings({
        priorityGrammarTargets: [...grammarTargets.filter((t) => t !== sourceKey), ...others],
      });
      return;
    }

    if (listKey && grammarTargets.includes(listKey)) {
      const others = activeGrammar
        .filter((x) => x.listId === g.listId && x.id !== g.id)
        .map((x) => `grammar:${x.id}`);
      onUpdateSettings({
        priorityGrammarTargets: [...grammarTargets.filter((t) => t !== listKey), ...others],
      });
      return;
    }

    if (grammarTargets.includes(itemKey)) {
      onUpdateSettings({
        priorityGrammarTargets: grammarTargets.filter((t) => t !== itemKey),
      });
    } else {
      onUpdateSettings({
        priorityGrammarTargets: [...grammarTargets, itemKey],
      });
    }
  };

  const renderVocabSourceNode = (src: VocabSource, indented: boolean) => {
    const activeLists = lists.filter((l) => l.sourceId === src.id && l.enabled);
    if (activeLists.length === 0) return null;
    const expandKey = `v-src-${src.id}`;
    const expanded = Boolean(expandedNodes[expandKey]);
    const state = getVocabSourceState(src.id);

    return (
      <div key={src.id} className={indented ? 'tree-indent' : ''}>
        <div className="tree-row">
          <button
            type="button"
            className="tree-expand-btn"
            onClick={() => toggleExpand(expandKey)}
            aria-label={`Expand ${src.name}`}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          <button
            type="button"
            className="tree-check-btn"
            onClick={() => toggleVocabSource(src.id)}
          >
            <TriCheck state={state} />
            <span className="tree-label-strong">{src.name}</span>
            <span className="tree-meta">
              {activeLists.length === 1 ? '1 active list' : `All ${activeLists.length} active`}
            </span>
          </button>
        </div>

        {expanded && (
          <div className="tree-indent">
            {activeLists.map((list) => {
              const checked =
                vocabTargets.includes(`source:${src.id}`) ||
                vocabTargets.includes(`list:${list.id}`);
              return (
                <div key={list.id} className="tree-row">
                  <button
                    type="button"
                    className="tree-check-btn"
                    style={{ paddingLeft: 20 }}
                    onClick={() => toggleVocabList(list)}
                  >
                    <TriCheck state={checked ? 'checked' : 'unchecked'} />
                    <span>{list.name}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderGrammarSourceNode = (src: VocabSource, indented: boolean) => {
    const srcItems = activeGrammar.filter((g) => g.sourceId === src.id);
    if (srcItems.length === 0) return null;
    const expandKey = `g-src-${src.id}`;
    const expanded = Boolean(expandedNodes[expandKey]);
    const state = getGrammarSourceState(src.id);
    const listsWithGr = lists.filter(
      (l) => l.sourceId === src.id && srcItems.some((g) => g.listId === l.id)
    );
    const ungroupedItems = srcItems.filter(
      (g) => !g.listId || !listsWithGr.some((l) => l.id === g.listId)
    );

    return (
      <div key={src.id} className={indented ? 'tree-indent' : ''}>
        <div className="tree-row">
          <button
            type="button"
            className="tree-expand-btn"
            onClick={() => toggleExpand(expandKey)}
            aria-label={`Expand grammar in ${src.name}`}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          <button
            type="button"
            className="tree-check-btn"
            onClick={() => toggleGrammarSource(src.id)}
          >
            <TriCheck state={state} />
            <span className="tree-label-strong">{src.name}</span>
            <span className="tree-meta">
              {srcItems.length} {srcItems.length === 1 ? 'pattern' : 'patterns'}
            </span>
          </button>
        </div>

        {expanded && (
          <div className="tree-indent">
            {listsWithGr.map((list) => {
              const listExpandKey = `g-list-${list.id}`;
              const listExpanded = expandedNodes[listExpandKey] ?? true;
              const listState = getGrammarListState(list.id);
              const listItems = srcItems.filter((g) => g.listId === list.id);

              return (
                <div key={list.id}>
                  <div className="tree-row">
                    <button
                      type="button"
                      className="tree-expand-btn"
                      onClick={() => toggleExpand(listExpandKey)}
                      aria-label={`Expand ${list.name}`}
                    >
                      {listExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                    <button
                      type="button"
                      className="tree-check-btn"
                      onClick={() => toggleGrammarList(list)}
                    >
                      <TriCheck state={listState} />
                      <span style={{ fontWeight: 500 }}>{list.name}</span>
                      <span className="tree-meta">{listItems.length}</span>
                    </button>
                  </div>

                  {listExpanded && (
                    <div className="tree-indent">
                      {listItems.map((g) => {
                        const checked =
                          grammarTargets.includes(`source:${src.id}`) ||
                          grammarTargets.includes(`list:${list.id}`) ||
                          grammarTargets.includes(`grammar:${g.id}`);
                        return (
                          <div key={g.id} className="tree-row">
                            <button
                              type="button"
                              className="tree-check-btn"
                              style={{ paddingLeft: 20 }}
                              onClick={() => toggleGrammarItem(g)}
                            >
                              <TriCheck state={checked ? 'checked' : 'unchecked'} />
                              <span style={{ fontWeight: 600, color: 'var(--accent-jade)' }}>
                                {g.pattern}
                              </span>
                              <span className="tree-meta">{g.title}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {ungroupedItems.map((g) => {
              const checked =
                grammarTargets.includes(`source:${src.id}`) ||
                grammarTargets.includes(`grammar:${g.id}`);
              return (
                <div key={g.id} className="tree-row">
                  <button
                    type="button"
                    className="tree-check-btn"
                    style={{ paddingLeft: 20 }}
                    onClick={() => toggleGrammarItem(g)}
                  >
                    <TriCheck state={checked ? 'checked' : 'unchecked'} />
                    <span style={{ fontWeight: 600, color: 'var(--accent-jade)' }}>
                      {g.pattern}
                    </span>
                    <span className="tree-meta">{g.title}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="stack"
      style={{
        gap: 12,
        padding: mode === 'grammar-only' ? 0 : '12px 13px',
        borderRadius: mode === 'grammar-only' ? 0 : 12,
        background: mode === 'grammar-only' ? 'transparent' : 'var(--bg-elevated)',
        border: mode === 'grammar-only' ? 'none' : '1px solid var(--border-subtle)',
      }}
    >
      {/* ==================== VOCABULARY MULTI-SELECT PRIORITY ==================== */}
      {mode === 'both' && (
        <div>
          <div className="row-between" style={{ marginBottom: 5 }}>
            <span className="field-label row" style={{ gap: 5, margin: 0 }}>
              <Sparkles size={13} style={{ color: 'var(--accent-jade)' }} />
              Vocabulary Priority Focus (Multi-Select)
            </span>
            {vocabTargets.length > 0 && (
              <button
                type="button"
                className="btn-link-clear"
                onClick={() => onUpdateSettings({ priorityVocabTargets: [] })}
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            id={`${idPrefix}-priority-vocab`}
            className={`multiselect-trigger ${vocabOpen ? 'open' : ''}`}
            aria-expanded={vocabOpen}
            onClick={() => {
              setVocabOpen((v) => !v);
              setGrammarOpen(false);
            }}
          >
            <span className="multiselect-trigger-text">
              {resolvedVocab.label
                ? resolvedVocab.label
                : `Balanced (All ${vocabIndex.activePoolSet.size} Active Words)`}
            </span>
            <ChevronDown
              size={15}
              style={{
                flexShrink: 0,
                transform: vocabOpen ? 'rotate(180deg)' : undefined,
                transition: 'transform 0.15s ease',
              }}
            />
          </button>

          {vocabOpen && (
            <div className="multiselect-tree-panel" role="group" aria-label="Select vocabulary priority lists">
              <div className="tree-panel-hint">
                Select whole books or mix specific chapters (draws from all active words while practicing these heavily):
              </div>

              {groups.map((grp) => {
                const hasAnyActive = grp.sources.some((s) =>
                  lists.some((l) => l.sourceId === s.id && l.enabled)
                );
                if (!hasAnyActive) return null;
                const grpKey = `v-grp-${grp.groupName}`;
                const expanded = expandedNodes[grpKey] ?? true;
                const grpState = getVocabGroupState(grp.sources);

                return (
                  <div key={grp.groupName}>
                    <div className="tree-row">
                      <button
                        type="button"
                        className="tree-expand-btn"
                        onClick={() => toggleExpand(grpKey)}
                        aria-label={`Expand ${grp.groupName}`}
                      >
                        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                      <button
                        type="button"
                        className="tree-check-btn"
                        onClick={() => toggleVocabGroup(grp.sources)}
                      >
                        <TriCheck state={grpState} />
                        <span className="tree-label-strong">{grp.groupName}</span>
                        <span className="tree-meta">Nested Books</span>
                      </button>
                    </div>
                    {expanded && grp.sources.map((s) => renderVocabSourceNode(s, true))}
                  </div>
                );
              })}

              {standalone.map((s) => renderVocabSourceNode(s, false))}
            </div>
          )}

          {resolvedVocab.labels.length > 0 && (
            <div className="row-wrap" style={{ gap: 5, marginTop: 6 }}>
              {vocabTargets.map((key, idx) => (
                <span key={key} className="tag tag-known" style={{ gap: 4 }}>
                  {resolvedVocab.labels[idx] ?? key}
                  <button
                    type="button"
                    aria-label={`Remove ${resolvedVocab.labels[idx] ?? key}`}
                    onClick={() =>
                      onUpdateSettings({
                        priorityVocabTargets: vocabTargets.filter((t) => t !== key),
                      })
                    }
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      display: 'inline-flex',
                      color: 'inherit',
                    }}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            {resolvedVocab.label ? (
              <>
                Draws from all <strong>{vocabIndex.activePoolSet.size}</strong> known words · Heavily practices{' '}
                <strong style={{ color: 'var(--accent-jade)' }}>
                  {resolvedVocab.words.length} words
                </strong>{' '}
                across {vocabTargets.length} selected {vocabTargets.length === 1 ? 'target' : 'targets'}
              </>
            ) : (
              <>Generates evenly across all {vocabIndex.activePoolSet.size} active known words.</>
            )}
          </div>
        </div>
      )}

      {/* ==================== GRAMMAR MULTI-SELECT PRIORITY ==================== */}
      <div>
        <div className="row-between" style={{ marginBottom: 5 }}>
          <span className="field-label row" style={{ gap: 5, margin: 0 }}>
            <BookMarked size={13} style={{ color: 'var(--accent-jade)' }} />
            Grammar Priority Focus (Multi-Select)
          </span>
          {grammarTargets.length > 0 && (
            <button
              type="button"
              className="btn-link-clear"
              onClick={() => onUpdateSettings({ priorityGrammarTargets: [] })}
            >
              Clear
            </button>
          )}
        </div>

        <button
          type="button"
          id={`${idPrefix}-priority-grammar`}
          className={`multiselect-trigger ${grammarOpen ? 'open' : ''}`}
          aria-expanded={grammarOpen}
          onClick={() => {
            setGrammarOpen((v) => !v);
            setVocabOpen(false);
          }}
        >
          <span className="multiselect-trigger-text">
            {resolvedGrammar.label
              ? resolvedGrammar.label
              : `Balanced (All ${activeGrammar.length} Active Patterns)`}
          </span>
          <ChevronDown
            size={15}
            style={{
              flexShrink: 0,
              transform: grammarOpen ? 'rotate(180deg)' : undefined,
              transition: 'transform 0.15s ease',
            }}
          />
        </button>

        {grammarOpen && (
          <div className="multiselect-tree-panel" role="group" aria-label="Select grammar priority targets">
            <div className="tree-panel-hint">
              Select whole books, specific chapters, or multiple individual grammar patterns:
            </div>

            {groups.map((grp) => {
              const hasGr = grp.sources.some((s) =>
                activeGrammar.some((g) => g.sourceId === s.id)
              );
              if (!hasGr) return null;
              const grpKey = `g-grp-${grp.groupName}`;
              const expanded = expandedNodes[grpKey] ?? true;
              const grpState = getGrammarGroupState(grp.sources);

              return (
                <div key={grp.groupName}>
                  <div className="tree-row">
                    <button
                      type="button"
                      className="tree-expand-btn"
                      onClick={() => toggleExpand(grpKey)}
                      aria-label={`Expand ${grp.groupName} grammar`}
                    >
                      {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                    <button
                      type="button"
                      className="tree-check-btn"
                      onClick={() => toggleGrammarGroup(grp.sources)}
                    >
                      <TriCheck state={grpState} />
                      <span className="tree-label-strong">{grp.groupName}</span>
                      <span className="tree-meta">Nested Books</span>
                    </button>
                  </div>
                  {expanded && grp.sources.map((s) => renderGrammarSourceNode(s, true))}
                </div>
              );
            })}

            {standalone.map((s) => renderGrammarSourceNode(s, false))}

            {activeGrammar.length === 0 && (
              <div style={{ padding: 10, fontSize: 12.5, color: 'var(--ink-muted)' }}>
                No active grammar patterns enabled yet. Enable patterns on the Grammar page.
              </div>
            )}
          </div>
        )}

        {resolvedGrammar.labels.length > 0 && (
          <div className="row-wrap" style={{ gap: 5, marginTop: 6 }}>
            {grammarTargets.map((key, idx) => (
              <span key={key} className="tag tag-review" style={{ gap: 4 }}>
                {resolvedGrammar.labels[idx] ?? key}
                <button
                  type="button"
                  aria-label={`Remove ${resolvedGrammar.labels[idx] ?? key}`}
                  onClick={() =>
                    onUpdateSettings({
                      priorityGrammarTargets: grammarTargets.filter((t) => t !== key),
                    })
                  }
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    display: 'inline-flex',
                    color: 'inherit',
                  }}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
          {resolvedGrammar.label ? (
            <>
              Practices{' '}
              <strong style={{ color: 'var(--accent-jade)' }}>
                {resolvedGrammar.targets.length}{' '}
                {resolvedGrammar.targets.length === 1 ? 'pattern' : 'patterns'}
              </strong>{' '}
              ({grammarTargets.length} selected) while always keeping phrasing natural &amp; native.
            </>
          ) : (
            <>Uses natural native Taiwanese Mandarin grammar freely (select targets above to practice specific patterns).</>
          )}
        </div>
      </div>
    </div>
  );
}
