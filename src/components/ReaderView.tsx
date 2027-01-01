import { useState } from 'react';
import {
  BookOpen,
  Clock,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  countHanziInParagraphs,
  formatStoryLengthLabel,
  generateStoryWithService,
  getStoryLengthTier,
} from '../services/aiService';
import type {
  AISettings,
  ContentType,
  GrammarTarget,
  StoryItem,
  VocabList,
  VocabSource,
  WordStatus,
} from '../types';
import {
  resolvePriorityGrammar,
  resolvePriorityVocab,
  type VocabPoolIndex,
} from '../utils/vocabPool';
import { InteractivePassage } from './InteractivePassage';
import { PriorityFocusSelectors } from './PriorityFocusSelectors';

interface ReaderViewProps {
  sources: VocabSource[];
  lists: VocabList[];
  grammar: GrammarTarget[];
  stories: StoryItem[];
  vocabIndex: VocabPoolIndex;
  settings: AISettings;
  onUpdateSettings: (patch: Partial<AISettings>) => void;
  onToggleSourceAll: (sourceId: string) => void;
  onToggleList: (listId: string) => void;
  onAddStory: (story: StoryItem) => void;
  onDeleteStory: (storyId: string) => void;
  onSetWordStatus: (
    payload: {
      hanzi: string;
      zhuyin: string;
      pinyin: string;
      meaning: string;
      pos?: string;
    },
    status: WordStatus,
    targetListId?: string
  ) => void;
  onNotify: (msg: string) => void;
}

const CONTENT_TYPES: { value: ContentType; label: string }[] = [
  { value: 'story', label: 'Short Story' },
  { value: 'dialogue', label: 'Dialogue' },
  { value: 'essay', label: 'Mini-Essay' },
  { value: 'journal', label: 'Journal Entry' },
];

const LENGTH_PRESETS: { chars: number; label: string }[] = [
  { chars: 100, label: '~100 Micro' },
  { chars: 300, label: '~300 Med' },
  { chars: 600, label: '~600 Long' },
  { chars: 1000, label: '~1000 Ext' },
];

export function ReaderView({
  sources,
  lists,
  grammar,
  stories,
  vocabIndex,
  settings,
  onUpdateSettings,
  onToggleSourceAll,
  onToggleList,
  onAddStory,
  onDeleteStory,
  onSetWordStatus,
  onNotify,
}: ReaderViewProps) {
  const [contentType, setContentType] = useState<ContentType>('story');
  const [length, setLength] = useState<number>(200);
  const [unknownBudget, setUnknownBudget] = useState<number>(10);
  const [prioritizeReview, setPrioritizeReview] = useState<boolean>(true);
  const [topic, setTopic] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [generatingStatus, setGeneratingStatus] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [activeStoryId, setActiveStoryId] = useState<string>(stories[0]?.id ?? '');
  const [mobileControlsOpen, setMobileControlsOpen] = useState<boolean>(true);

  const currentStory = stories.find((s) => s.id === activeStoryId) ?? stories[0] ?? null;

  const isSourceEnabled = (sourceId: string) => {
    const sub = lists.filter((l) => l.sourceId === sourceId);
    return sub.length > 0 && sub.some((l) => l.enabled);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setGeneratingStatus('Generating Taiwanese Mandarin…');
    setErrorMsg('');
    try {
      const pVocab = resolvePriorityVocab(
        settings.priorityVocabTargets,
        vocabIndex,
        sources,
        lists
      );
      const pGrammar = resolvePriorityGrammar(
        settings.priorityGrammarTargets,
        grammar,
        sources,
        lists
      );
      const story = await generateStoryWithService(
        {
          contentType,
          length,
          topic,
          unknownBudget,
          prioritizeReview,
          knownWords: vocabIndex.activeKnownWords,
          allWords: Array.from(vocabIndex.byHanzi.values()),
          reviewWords: vocabIndex.reviewQueue,
          activeGrammar: grammar.filter((g) => g.enabled),
          allGrammar: grammar,
          priorityVocabLabel: pVocab.label,
          priorityVocabWords: pVocab.words,
          priorityGrammarLabel: pGrammar.label,
          priorityGrammarTargets: pGrammar.targets,
          onProgress: (status) => setGeneratingStatus(status),
        },
        settings
      );
      const actualHanzi = countHanziInParagraphs(story.paragraphs);
      onAddStory(story);
      setActiveStoryId(story.id);
      onNotify(`Generated "${story.title}" (${actualHanzi} Hanzi) and saved offline`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate story. Please try again.');
    } finally {
      setGenerating(false);
      setGeneratingStatus('');
    }
  };

  const dangdaiSources = sources.filter((s) => s.group === 'Dangdai Textbook');
  const tocflLists = lists.filter((l) => l.sourceId === 'src-tocfl');
  const otherSources = sources.filter(
    (s) => s.group !== 'Dangdai Textbook' && s.id !== 'src-tocfl'
  );

  const shortTocflLabel = (name: string) =>
    name.replace(/\s*\([^)]*\)/g, '').trim();

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reader & Story Generator</h1>
          <p className="page-subtitle">
            Generate i+1 Taiwanese Mandarin reading passages from your full known pool while focusing on newly learned vocabulary and grammar.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setMobileControlsOpen((v) => !v)}
        >
          <SlidersHorizontal size={15} />
          {mobileControlsOpen ? 'Hide Controls' : 'Show Controls'}
        </button>
      </div>

      <div className="two-col-layout" style={{ gridTemplateColumns: mobileControlsOpen ? undefined : '1fr' }}>
        {/* Left Controls Sidebar */}
        {mobileControlsOpen && (
          <aside className="stack">
            <div className="card card-padded stack" style={{ gap: 15 }}>
              {/* Active Pool Snapshot */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--accent-jade-soft)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: 'var(--accent-jade)', fontWeight: 600 }}>
                    Active Known Pool (Deduplicated)
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent-jade)' }}>
                    {vocabIndex.activePoolSet.size}{' '}
                    <span style={{ fontSize: 13, fontWeight: 500 }}>unique words</span>
                  </div>
                  {vocabIndex.overlapCount > 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                      {vocabIndex.overlapCount} cross-source duplicates merged
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>Review / Hard</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--status-hard)' }}>
                    {vocabIndex.reviewQueue.length}
                  </div>
                </div>
              </div>

              {/* Active Sources Quick Toggle */}
              <div className="stack" style={{ gap: 8 }}>
                <span className="field-label" style={{ marginBottom: 0 }}>
                  Active Sources (Quick Filter)
                </span>

                {dangdaiSources.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 4 }}>
                      Dangdai Textbook
                    </div>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      {dangdaiSources.map((src) => {
                        const enabled = isSourceEnabled(src.id);
                        return (
                          <button
                            key={src.id}
                            type="button"
                            className={`chip-toggle ${enabled ? 'active' : ''}`}
                            onClick={() => onToggleSourceAll(src.id)}
                          >
                            <span>{enabled ? '✓' : '+'}</span>
                            {src.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tocflLists.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 4 }}>
                      TOCFL Levels
                    </div>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      {tocflLists.map((list) => (
                        <button
                          key={list.id}
                          type="button"
                          id={`reader-quick-${list.id}`}
                          className={`chip-toggle ${list.enabled ? 'active' : ''}`}
                          onClick={() => onToggleList(list.id)}
                          title={list.name}
                        >
                          <span>{list.enabled ? '✓' : '+'}</span>
                          {shortTocflLabel(list.name)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {otherSources.length > 0 && (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {otherSources.map((src) => {
                      const enabled = isSourceEnabled(src.id);
                      return (
                        <button
                          key={src.id}
                          type="button"
                          className={`chip-toggle ${enabled ? 'active' : ''}`}
                          onClick={() => onToggleSourceAll(src.id)}
                        >
                          <span>{enabled ? '✓' : '+'}</span>
                          {src.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Separate Vocabulary Priority & Grammar Priority Dropdowns */}
              <PriorityFocusSelectors
                sources={sources}
                lists={lists}
                grammar={grammar}
                vocabIndex={vocabIndex}
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                idPrefix="reader"
              />

              {/* Prioritize Review & Hard Words Toggle */}
              <div
                className="row-between"
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Prioritize Review & Hard Words</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    Weave {vocabIndex.reviewQueue.length} queued words into new stories
                  </div>
                </div>
                <button
                  type="button"
                  id="reader-prioritize-review-toggle"
                  role="switch"
                  aria-checked={prioritizeReview}
                  aria-label="Prioritize Review and Hard Words"
                  className="toggle-switch"
                  onClick={() => setPrioritizeReview((v) => !v)}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {/* Content Type */}
              <div>
                <span className="field-label">Content Type</span>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: 6,
                  }}
                >
                  {CONTENT_TYPES.map((ct) => (
                    <button
                      key={ct.value}
                      type="button"
                      id={`reader-type-${ct.value}`}
                      className={`btn btn-sm ${contentType === ct.value ? 'btn-soft' : ''}`}
                      onClick={() => setContentType(ct.value)}
                    >
                      {ct.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Length Slider (ROM) */}
              <div>
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <label htmlFor="target-length-slider" className="field-label" style={{ margin: 0 }}>
                    Target Length (Approx.)
                  </label>
                  <span className="tag">
                    ~{length} chars · {getStoryLengthTier(length)}
                  </span>
                </div>
                <input
                  id="target-length-slider"
                  type="range"
                  min={100}
                  max={1000}
                  step={50}
                  value={length}
                  onChange={(e) => setLength(Number(e.target.value))}
                />
                <div
                  className="row-between"
                  style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}
                >
                  {LENGTH_PRESETS.map((preset) => (
                    <button
                      key={preset.chars}
                      type="button"
                      onClick={() => setLength(preset.chars)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: '1px 2px',
                        fontSize: 11.5,
                        cursor: 'pointer',
                        color:
                          length === preset.chars ? 'var(--accent-jade)' : 'var(--ink-muted)',
                        fontWeight: length === preset.chars ? 700 : 400,
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Unknown Word Budget Slider */}
              <div>
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <label htmlFor="unknown-budget-slider" className="field-label" style={{ margin: 0 }}>
                    Unknown Word Budget (i+1)
                  </label>
                  <span className="tag tag-unknown">~{unknownBudget}% new</span>
                </div>
                <input
                  id="unknown-budget-slider"
                  type="range"
                  min={5}
                  max={20}
                  step={1}
                  value={unknownBudget}
                  onChange={(e) => setUnknownBudget(Number(e.target.value))}
                />
                <div
                  className="row-between"
                  style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}
                >
                  <span>5% Easy</span>
                  <span>10% Ideal</span>
                  <span>20% Stretch</span>
                </div>
              </div>

              {/* Topic / Tone Input */}
              <div>
                <label htmlFor="reader-topic-input" className="field-label">
                  Topic or Tone (Optional)
                </label>
                <input
                  id="reader-topic-input"
                  type="text"
                  className="input"
                  placeholder="e.g., Taipei night market, taking the MRT to Tamsui, lighthearted..."
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>

              {errorMsg && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--status-hard-bg)',
                    color: 'var(--status-hard)',
                    fontSize: 13,
                  }}
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                id="reader-generate-btn"
                className="btn btn-primary"
                style={{ width: '100%', minHeight: 44 }}
                onClick={handleGenerate}
                disabled={generating}
              >
                {generating ? <Loader2 size={17} className="spin" /> : <Sparkles size={17} />}
                {generating ? generatingStatus || 'Generating Taiwanese Mandarin…' : 'Generate Reading Passage'}
              </button>
            </div>

            {/* Saved Offline Stories Library */}
            {stories.length > 0 && (
              <div className="card card-padded stack" style={{ gap: 10 }}>
                <div className="row-between">
                  <div className="row" style={{ gap: 6, fontWeight: 600, fontSize: 14 }}>
                    <Clock size={15} />
                    Saved Offline Stories ({stories.length})
                  </div>
                </div>
                <div className="stack" style={{ gap: 6 }}>
                  {stories.map((st) => {
                    const active = st.id === currentStory?.id;
                    return (
                      <div
                        key={st.id}
                        className="row-between"
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: active ? 'var(--accent-jade-soft)' : 'var(--bg-elevated)',
                          border: active
                            ? '1px solid rgba(27, 101, 87, 0.3)'
                            : '1px solid var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveStoryId(st.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            textAlign: 'left',
                            padding: 0,
                            flex: 1,
                          }}
                        >
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: active ? 700 : 500,
                              color: active ? 'var(--accent-jade)' : 'var(--ink-primary)',
                            }}
                          >
                            {st.title}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {CONTENT_TYPES.find((c) => c.value === st.contentType)?.label} ·{' '}
                            {formatStoryLengthLabel(st.length)}
                          </div>
                        </button>
                        {stories.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
                            aria-label={`Delete story ${st.title}`}
                            onClick={() => onDeleteStory(st.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Right Editorial Reader Pane */}
        <section>
          {currentStory ? (
            <InteractivePassage
              title={currentStory.title}
              titleZhuyin={currentStory.titleZhuyin}
              paragraphs={currentStory.paragraphs}
              englishSummary={currentStory.englishSummary}
              grammarUsed={currentStory.grammarUsed}
              reviewWordsIncluded={currentStory.reviewWordsIncluded}
              priorityVocabLabel={currentStory.priorityVocabLabel}
              priorityGrammarLabel={currentStory.priorityGrammarLabel}
              priorityWordsIncluded={currentStory.priorityWordsIncluded}
              sourceMode={currentStory.sourceMode}
              vocabIndex={vocabIndex}
              activeGrammar={grammar}
              sources={sources}
              lists={lists}
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              onSetWordStatus={onSetWordStatus}
            />
          ) : (
            <div className="card card-padded" style={{ textAlign: 'center', padding: 48 }}>
              <BookOpen size={36} style={{ color: 'var(--ink-muted)', marginBottom: 10 }} />
              <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
                No saved stories yet. Click &ldquo;Generate Reading Passage&rdquo; to create your first graded passage.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
