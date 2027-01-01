import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Square,
  Type,
  Volume2,
} from 'lucide-react';
import type {
  AISettings,
  GrammarTarget,
  PhoneticScript,
  ReadingParagraph,
  VocabList,
  VocabSource,
  WordStatus,
  WordToken,
} from '../types';
import { countHanziInParagraphs } from '../services/aiService';
import { speakTaiwaneseMandarin, stopSpeaking } from '../utils/speech';
import {
  computeReadingCoverage,
  getTokenLearningState,
  isChineseWordToken,
  type VocabPoolIndex,
} from '../utils/vocabPool';
import { WordPopover } from './WordPopover';

interface InteractivePassageProps {
  title: string;
  titleZhuyin?: string;
  paragraphs: ReadingParagraph[];
  englishSummary?: string;
  grammarUsed?: string[];
  reviewWordsIncluded?: string[];
  priorityVocabLabel?: string;
  priorityGrammarLabel?: string;
  priorityWordsIncluded?: string[];
  sourceMode?: 'demo' | 'ai';
  vocabIndex: VocabPoolIndex;
  activeGrammar: GrammarTarget[];
  sources: VocabSource[];
  lists: VocabList[];
  settings: AISettings;
  onUpdateSettings: (patch: Partial<AISettings>) => void;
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
}

export function InteractivePassage({
  title,
  titleZhuyin,
  paragraphs,
  englishSummary,
  grammarUsed = [],
  reviewWordsIncluded = [],
  priorityVocabLabel,
  priorityGrammarLabel,
  priorityWordsIncluded = [],
  sourceMode,
  vocabIndex,
  activeGrammar,
  sources,
  lists,
  settings,
  onUpdateSettings,
  onSetWordStatus,
}: InteractivePassageProps) {
  const [selectedToken, setSelectedToken] = useState<{
    paraIdx: number;
    tokenIdx: number;
    token: WordToken;
  } | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [isReadingAll, setIsReadingAll] = useState(false);

  const showRuby = settings.showRubyByDefault;
  const phoneticScript: PhoneticScript = settings.defaultPhonetic;

  const coverage = useMemo(
    () => computeReadingCoverage(paragraphs, vocabIndex, activeGrammar),
    [paragraphs, vocabIndex, activeGrammar]
  );

  const hanziCount = useMemo(() => countHanziInParagraphs(paragraphs), [paragraphs]);

  const fullPlainText = useMemo(
    () =>
      paragraphs
        .map((p) => (p.speaker ? `${p.speaker}：` : '') + p.tokens.map((t) => t.text).join(''))
        .join('\n'),
    [paragraphs]
  );

  const handleToggleReadAll = () => {
    if (isReadingAll) {
      stopSpeaking();
      setIsReadingAll(false);
      return;
    }
    speakTaiwaneseMandarin(`${title}。${fullPlainText}`, settings.speechRate, {
      onStart: () => setIsReadingAll(true),
      onEnd: () => setIsReadingAll(false),
      onError: () => setIsReadingAll(false),
    });
  };

  const renderRubyLabel = (token: WordToken) => {
    const known = vocabIndex.byHanzi.get(token.text);
    const zy = known?.zhuyin || token.zhuyin || '';
    const py = known?.pinyin || token.pinyin || '';
    if (phoneticScript === 'zhuyin') return zy;
    if (phoneticScript === 'pinyin') return py;
    if (zy && py) return `${zy} · ${py}`;
    return zy || py;
  };

  const knownPctBar = coverage.totalWords ? (coverage.knownCount / coverage.totalWords) * 100 : 100;
  const reviewPctBar = coverage.totalWords ? (coverage.reviewCount / coverage.totalWords) * 100 : 0;
  const hardPctBar = coverage.totalWords ? (coverage.hardCount / coverage.totalWords) * 100 : 0;
  const unknownPctBar = coverage.totalWords ? (coverage.unknownCount / coverage.totalWords) * 100 : 0;

  const combinedGrammar = useMemo(() => {
    const set = new Set<string>(grammarUsed);
    coverage.matchedGrammar.forEach((g) => set.add(g.pattern));
    return Array.from(set);
  }, [grammarUsed, coverage.matchedGrammar]);

  return (
    <div className="card">
      {/* Global Reading & Phonetics Toolbar */}
      <div className="reading-toolbar">
        <div className="row-wrap" style={{ gap: 8 }}>
          <button
            type="button"
            id="toolbar-toggle-ruby"
            className={`btn btn-sm ${showRuby ? 'btn-primary' : ''}`}
            onClick={() => onUpdateSettings({ showRubyByDefault: !showRuby })}
          >
            {showRuby ? <EyeOff size={15} /> : <Eye size={15} />}
            {showRuby ? 'Hide Phonetics' : 'Show Zhuyin'}
          </button>

          <div className="segmented" role="group" aria-label="Phonetic script">
            <button
              type="button"
              id="toolbar-script-zhuyin"
              className={`segmented-btn ${phoneticScript === 'zhuyin' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ defaultPhonetic: 'zhuyin' })}
            >
              Zhuyin
            </button>
            <button
              type="button"
              id="toolbar-script-pinyin"
              className={`segmented-btn ${phoneticScript === 'pinyin' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ defaultPhonetic: 'pinyin' })}
            >
              Pinyin
            </button>
            <button
              type="button"
              id="toolbar-script-both"
              className={`segmented-btn ${phoneticScript === 'both' ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ defaultPhonetic: 'both' })}
            >
              Both
            </button>
          </div>
        </div>

        <div className="row-wrap" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() =>
              onUpdateSettings({
                readingFont: settings.readingFont === 'sans' ? 'serif' : 'sans',
              })
            }
            title="Switch reading font style"
          >
            <Type size={15} />
            {settings.readingFont === 'sans' ? 'Sans' : 'Serif'}
          </button>

          <div className="segmented" role="group" aria-label="Font size">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                className={`segmented-btn ${settings.fontSize === sz ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ fontSize: sz })}
                style={{ padding: '4px 9px' }}
              >
                {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : 'L'}
              </button>
            ))}
          </div>

          <button
            type="button"
            id="toolbar-read-aloud"
            className={`btn btn-sm ${isReadingAll ? 'btn-hard' : 'btn-soft'}`}
            onClick={handleToggleReadAll}
          >
            {isReadingAll ? <Square size={14} /> : <Volume2 size={15} />}
            {isReadingAll ? 'Stop' : 'Read Aloud'}
          </button>
        </div>
      </div>

      {/* Editorial Article Canvas */}
      <article
        className={`reading-article font-${settings.readingFont} size-${settings.fontSize} ${
          showRuby ? 'with-ruby' : ''
        }`}
      >
        <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 4 }}>
          <h2 className="reading-title">{title}</h2>
          {sourceMode && (
            <span className="tag" style={{ flexShrink: 0 }}>
              {sourceMode === 'ai' ? 'AI Generated' : 'Offline Demo'}
            </span>
          )}
        </div>
        {showRuby && titleZhuyin && phoneticScript !== 'pinyin' && (
          <p className="reading-title-zhuyin">{titleZhuyin}</p>
        )}

        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--ink-muted)' }}>
          Tap any whole word to hear Taiwanese Mandarin (zh-TW) audio, reveal Zhuyin/Pinyin or definition, or update its learning status.
        </p>

        <div>
          {paragraphs.map((para, pIdx) => (
            <p key={pIdx} className="reading-paragraph">
              {para.speaker && <span className="dialogue-speaker">{para.speaker}</span>}
              {para.tokens.map((token, tIdx) => {
                if (!isChineseWordToken(token.text, token.isPunctuation)) {
                  return (
                    <span key={tIdx} className="word-punct">
                      {token.text}
                    </span>
                  );
                }

                const state = getTokenLearningState(token.text, vocabIndex);
                const isSelected =
                  selectedToken?.paraIdx === pIdx && selectedToken?.tokenIdx === tIdx;
                const rubyText = showRuby ? renderRubyLabel(token) : '';

                return (
                  <button
                    key={tIdx}
                    type="button"
                    className={`word-token state-${state} ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedToken({ paraIdx: pIdx, tokenIdx: tIdx, token })}
                    aria-label={`${token.text} — tap to inspect word`}
                  >
                    {showRuby && rubyText && <span className="word-token-ruby">{rubyText}</span>}
                    <span className="word-token-text">{token.text}</span>
                  </button>
                );
              })}
            </p>
          ))}
        </div>

        {/* Collapsible English Summary Drawer */}
        {englishSummary && (
          <div style={{ marginTop: 24, borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
            <button
              type="button"
              id="toggle-english-summary"
              className="btn btn-sm btn-ghost"
              onClick={() => setShowSummary((v) => !v)}
              style={{ paddingLeft: 4 }}
            >
              {showSummary ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              {showSummary ? 'Hide English Summary & Translation' : 'Show English Summary & Translation'}
            </button>
            {showSummary && (
              <div
                style={{
                  marginTop: 10,
                  padding: '14px 16px',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 14.5,
                  lineHeight: 1.7,
                  color: 'var(--ink-secondary)',
                  fontFamily: 'var(--font-sans-tc)',
                }}
              >
                {englishSummary}
              </div>
            )}
          </div>
        )}
      </article>

      {/* Coverage Meter & Legend Footer */}
      <div className="coverage-bar-wrap">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>
            Estimated Known Coverage:{' '}
            <span style={{ color: 'var(--accent-jade)', fontSize: 16 }}>{coverage.knownPercent}%</span>
            <span style={{ fontWeight: 400, color: 'var(--ink-muted)', marginLeft: 8, fontSize: 12.5 }}>
              ({hanziCount} chars · {coverage.totalWords} words)
            </span>
          </div>
          <div className="row-wrap" style={{ fontSize: 12 }}>
            <span className="tag tag-known">Known {coverage.knownCount}</span>
            <span className="tag tag-review">Review {coverage.reviewCount}</span>
            <span className="tag tag-hard">Hard {coverage.hardCount}</span>
            <span className="tag tag-unknown">New {coverage.unknownCount}</span>
          </div>
        </div>

        <div className="coverage-meter-track" aria-label="Vocabulary coverage meter">
          <div className="meter-known" style={{ width: `${knownPctBar}%` }} />
          <div className="meter-review" style={{ width: `${reviewPctBar}%` }} />
          <div className="meter-hard" style={{ width: `${hardPctBar}%` }} />
          <div className="meter-unknown" style={{ width: `${unknownPctBar}%` }} />
        </div>

        <div className="row-wrap" style={{ justifyContent: 'space-between', gap: 10 }}>
          <div className="row-wrap" style={{ gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Grammar Targets Used:</span>
            {combinedGrammar.length > 0 ? (
              combinedGrammar.map((g) => (
                <span key={g} className="tag tag-known">
                  {g}
                </span>
              ))
            ) : (
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Everyday sentence patterns</span>
            )}
          </div>

          {reviewWordsIncluded.length > 0 && (
            <div className="row-wrap" style={{ gap: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Review Words Woven In:</span>
              {reviewWordsIncluded.slice(0, 6).map((w) => (
                <span key={w} className="tag tag-review">
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>

        {(priorityVocabLabel || priorityGrammarLabel || priorityWordsIncluded.length > 0) && (
          <div className="row-wrap" style={{ gap: 6, marginTop: 8 }}>
            {priorityVocabLabel && (
              <span className="tag tag-known">Vocab Priority: {priorityVocabLabel}</span>
            )}
            {priorityGrammarLabel && (
              <span className="tag tag-known">Grammar Priority: {priorityGrammarLabel}</span>
            )}
            {priorityWordsIncluded.slice(0, 6).map((w) => (
              <span key={w} className="tag tag-unknown">
                {w}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Tap-to-Inspect Word Popover */}
      {selectedToken && (
        <WordPopover
          token={selectedToken.token}
          vocabWord={vocabIndex.byHanzi.get(selectedToken.token.text)}
          sources={sources}
          lists={lists}
          speechRate={settings.speechRate}
          initialShowZhuyin={showRuby}
          onClose={() => setSelectedToken(null)}
          onSetWordStatus={onSetWordStatus}
        />
      )}
    </div>
  );
}
