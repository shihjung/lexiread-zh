import { useState } from 'react';
import { ArrowRightLeft, Loader2, Sparkles, Wand2 } from 'lucide-react';
import { adaptTextWithService } from '../services/aiService';
import type {
  AdaptedTextItem,
  AISettings,
  GrammarTarget,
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

interface TranslatorViewProps {
  sources: VocabSource[];
  lists: VocabList[];
  grammar: GrammarTarget[];
  adaptations: AdaptedTextItem[];
  vocabIndex: VocabPoolIndex;
  settings: AISettings;
  onUpdateSettings: (patch: Partial<AISettings>) => void;
  onAddAdaptation: (item: AdaptedTextItem) => void;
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

const SAMPLE_INPUTS = [
  {
    label: 'English Taipei Travel',
    text: 'When visiting Taipei for the first time, taking the metro and local buses is the easiest way to explore. Convenience stores are on nearly every corner, offering affordable bento meals and bubble milk tea. In the evening, heading to a night market with friends is an unforgettable cultural experience.',
  },
  {
    label: 'Simplified → Taiwanese',
    text: '周末我常坐地铁去安静的咖啡馆，打开电脑屏幕，连上网络后用软件整理资料，再发到我的博客里分享给朋友。中午顺便买一份盒饭，既方便又省时间。',
  },
  {
    label: 'Advanced Traditional',
    text: '在資訊爆炸的數位時代，欲於日常通勤與繁忙課業之間維持深度閱讀之習慣，關鍵在於建立低門檻且具延續性的語境輸入流程，並適時透過同儕交流深化理解。',
  },
];

export function TranslatorView({
  sources,
  lists,
  grammar,
  adaptations,
  vocabIndex,
  settings,
  onUpdateSettings,
  onAddAdaptation,
  onSetWordStatus,
  onNotify,
}: TranslatorViewProps) {
  const [sourceText, setSourceText] = useState(SAMPLE_INPUTS[1].text);
  const [mode, setMode] = useState<'full' | 'summary'>('full');
  const [knownWordEmphasis, setKnownWordEmphasis] = useState<number>(88);
  const [prioritizeReview, setPrioritizeReview] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(adaptations[0]?.id ?? '');

  const currentResult = adaptations.find((a) => a.id === selectedId) ?? adaptations[0] ?? null;

  const handleAdapt = async () => {
    if (!sourceText.trim()) {
      setErrorMsg('Please paste some text to translate or adapt first.');
      return;
    }
    setLoading(true);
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
      const result = await adaptTextWithService(
        {
          sourceText,
          mode,
          knownWordEmphasis,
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
        },
        settings
      );
      onAddAdaptation(result);
      setSelectedId(result.id);
      onNotify('Adapted text into graded Taiwanese Mandarin');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to adapt text. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Graded Text Translator & Adapter</h1>
          <p className="page-subtitle">
            Paste English, other languages, Simplified Chinese, or harder Traditional Chinese to adapt it into graded Taiwanese Mandarin.
          </p>
        </div>
      </div>

      <div className="two-col-layout" style={{ gridTemplateColumns: 'minmax(320px, 410px) minmax(0, 1fr)' }}>
        {/* Input & Options Panel */}
        <div className="card card-padded stack" style={{ gap: 15 }}>
          <div>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <label htmlFor="translator-source-input" className="field-label" style={{ margin: 0 }}>
                Source Text
              </label>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {sourceText.trim().length} chars
              </span>
            </div>
            <div className="row-wrap" style={{ marginBottom: 8 }}>
              {SAMPLE_INPUTS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  className="chip-toggle"
                  onClick={() => setSourceText(s.text)}
                >
                  Sample: {s.label}
                </button>
              ))}
            </div>
            <textarea
              id="translator-source-input"
              className="textarea"
              rows={6}
              placeholder="Paste a news article, blog post, email, transcript, or Chinese excerpt to simplify…"
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
            />
          </div>

          {/* Mode */}
          <div>
            <span className="field-label">Output Mode</span>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                type="button"
                id="translator-mode-full"
                className={`segmented-btn ${mode === 'full' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setMode('full')}
              >
                Full Adapted Translation
              </button>
              <button
                type="button"
                id="translator-mode-summary"
                className={`segmented-btn ${mode === 'summary' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setMode('summary')}
              >
                Key Points Summary
              </button>
            </div>
          </div>

          {/* Known-Word Emphasis Slider */}
          <div>
            <div className="row-between" style={{ marginBottom: 4 }}>
              <label htmlFor="translator-emphasis-slider" className="field-label" style={{ margin: 0 }}>
                Known-Word Emphasis
              </label>
              <span className="tag tag-known">Target {knownWordEmphasis}% known</span>
            </div>
            <input
              id="translator-emphasis-slider"
              type="range"
              min={75}
              max={95}
              step={1}
              value={knownWordEmphasis}
              onChange={(e) => setKnownWordEmphasis(Number(e.target.value))}
            />
          </div>

          {/* Separate Vocabulary & Grammar Priority Dropdowns */}
          <PriorityFocusSelectors
            sources={sources}
            lists={lists}
            grammar={grammar}
            vocabIndex={vocabIndex}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            idPrefix="translator"
          />

          {/* Prioritize Review Toggle */}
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
                Prefer words from your review queue where natural
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prioritizeReview}
              aria-label="Prioritize Review and Hard Words"
              className="toggle-switch"
              onClick={() => setPrioritizeReview((v) => !v)}
            >
              <span className="toggle-knob" />
            </button>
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
            id="translator-adapt-btn"
            className="btn btn-primary"
            style={{ width: '100%', minHeight: 44 }}
            onClick={handleAdapt}
            disabled={loading}
          >
            {loading ? <Loader2 size={17} className="spin" /> : <Wand2 size={17} />}
            {loading ? 'Adapting to Taiwanese Mandarin…' : 'Translate & Adapt Text'}
          </button>

          {adaptations.length > 1 && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <span className="field-label">Recent Adaptations</span>
              <div className="row-wrap">
                {adaptations.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`chip-toggle ${item.id === currentResult?.id ? 'active' : ''}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Output Pane */}
        <section className="stack">
          {currentResult ? (
            <>
              <InteractivePassage
                title={currentResult.title}
                paragraphs={currentResult.paragraphs}
                englishSummary={currentResult.englishSummary}
                grammarUsed={currentResult.grammarUsed}
                priorityVocabLabel={currentResult.priorityVocabLabel}
                priorityGrammarLabel={currentResult.priorityGrammarLabel}
                sourceMode={currentResult.sourceMode}
                vocabIndex={vocabIndex}
                activeGrammar={grammar}
                sources={sources}
                lists={lists}
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                onSetWordStatus={onSetWordStatus}
              />

              {/* Adaptations Made Card */}
              <div className="card card-padded">
                <div className="row" style={{ marginBottom: 12 }}>
                  <ArrowRightLeft size={17} style={{ color: 'var(--accent-jade)' }} />
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    Adaptations Made ({currentResult.adaptations.length})
                  </h3>
                </div>
                {currentResult.adaptations.length > 0 ? (
                  <div className="stack" style={{ gap: 10 }}>
                    {currentResult.adaptations.map((note, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 12,
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div className="row-wrap" style={{ gap: 8 }}>
                            <span style={{ color: 'var(--ink-muted)', textDecoration: 'line-through', fontSize: 13.5 }}>
                              {note.original}
                            </span>
                            <span style={{ color: 'var(--accent-jade)', fontWeight: 700 }}>→</span>
                            <span style={{ fontFamily: 'var(--font-serif-tc)', fontSize: 18, fontWeight: 700 }}>
                              {note.adapted}
                            </span>
                            {note.zhuyin && (
                              <span className="tag tag-known">{note.zhuyin}</span>
                            )}
                          </div>
                          <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 4 }}>
                            {note.reason}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-muted)' }}>
                    All ideas were expressed using your familiar vocabulary with no unfamiliar substitutions required.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="card card-padded" style={{ textAlign: 'center', padding: '56px 28px' }}>
              <Sparkles size={34} style={{ color: 'var(--accent-jade)', marginBottom: 12 }} />
              <h3 style={{ margin: '0 0 6px', fontSize: 18 }}>Ready to Adapt Any Text</h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-secondary)', maxWidth: 440, marginInline: 'auto' }}>
                Pick a sample on the left or paste your own text, then click &ldquo;Translate & Adapt Text&rdquo; for interactive whole-word reading in Taiwanese Mandarin.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
