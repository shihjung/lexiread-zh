import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Languages,
  Volume2,
  X,
} from 'lucide-react';
import { LEARNED_LIST_ID } from '../data/seedData';
import type {
  DeduplicatedWord,
  VocabList,
  VocabSource,
  WordStatus,
  WordToken,
} from '../types';
import { speakTaiwaneseMandarin } from '../utils/speech';

interface WordPopoverProps {
  token: WordToken;
  vocabWord?: DeduplicatedWord;
  sources: VocabSource[];
  lists: VocabList[];
  speechRate: number;
  initialShowZhuyin: boolean;
  onClose: () => void;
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

export function WordPopover({
  token,
  vocabWord,
  sources,
  lists,
  speechRate,
  initialShowZhuyin,
  onClose,
  onSetWordStatus,
}: WordPopoverProps) {
  const [showZhuyin, setShowZhuyin] = useState(initialShowZhuyin);
  const [showPinyin, setShowPinyin] = useState(false);
  const [showMeaning, setShowMeaning] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const defaultListId =
    lists.find((l) => l.id === LEARNED_LIST_ID)?.id ?? lists[0]?.id ?? LEARNED_LIST_ID;
  const [targetListId, setTargetListId] = useState(defaultListId);

  const hanzi = token.text;
  const zhuyin = vocabWord?.zhuyin || token.zhuyin || '';
  const pinyin = vocabWord?.pinyin || token.pinyin || '';
  const meaning = vocabWord?.meaning || token.meaning || '(No English definition yet)';
  const pos = vocabWord?.pos || token.pos;
  const currentStatus = vocabWord
    ? vocabWord.status === 'hard'
      ? 'hard'
      : vocabWord.status === 'review'
        ? 'review'
        : vocabWord.inActivePool
          ? 'known'
          : 'inactive'
    : 'unknown';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePlay = () => {
    speakTaiwaneseMandarin(hanzi, speechRate, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const handleStatusAction = (status: WordStatus) => {
    onSetWordStatus(
      { hanzi, zhuyin, pinyin, meaning, pos },
      status,
      vocabWord ? undefined : targetListId
    );
  };

  const sourceNameById = new Map(sources.map((s) => [s.id, s.name]));

  return (
    <div
      className="popover-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Word details: ${hanzi}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="word-popover">
        <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 14 }}>
          <div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <span className="popover-hanzi">{hanzi}</span>
              {pos && <span className="tag">{pos}</span>}
              {currentStatus === 'known' && <span className="tag tag-known">Known</span>}
              {currentStatus === 'review' && <span className="tag tag-review">Review</span>}
              {currentStatus === 'hard' && <span className="tag tag-hard">Hard</span>}
              {currentStatus === 'unknown' && <span className="tag tag-unknown">New Word</span>}
              {currentStatus === 'inactive' && <span className="tag">List Inactive</span>}
            </div>
            {vocabWord && vocabWord.memberships.length > 0 && (
              <div className="row-wrap" style={{ marginTop: 8 }}>
                {vocabWord.memberships.map((m) => (
                  <span
                    key={m.listId}
                    className={`tag ${m.enabled ? 'tag-known' : ''}`}
                    title={m.enabled ? 'Active vocabulary list' : 'Inactive vocabulary list'}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close popover"
          >
            <X size={18} />
          </button>
        </div>

        {/* On-Demand Recall Controls */}
        <div className="row-wrap" style={{ marginBottom: 14 }}>
          <button
            type="button"
            id="popover-play-audio"
            className={`btn btn-sm ${speaking ? 'btn-primary' : 'btn-soft'}`}
            onClick={handlePlay}
          >
            <Volume2 size={16} />
            {speaking ? 'Speaking (zh-TW)…' : 'Play Pronunciation'}
          </button>
          <button
            type="button"
            id="popover-toggle-zhuyin"
            className={`btn btn-sm ${showZhuyin ? 'btn-soft' : ''}`}
            onClick={() => setShowZhuyin((v) => !v)}
          >
            {showZhuyin ? <EyeOff size={15} /> : <Eye size={15} />}
            {showZhuyin ? 'Hide Zhuyin' : 'Show Zhuyin'}
          </button>
          <button
            type="button"
            id="popover-toggle-pinyin"
            className={`btn btn-sm ${showPinyin ? 'btn-soft' : ''}`}
            onClick={() => setShowPinyin((v) => !v)}
          >
            <Languages size={15} />
            {showPinyin ? 'Hide Pinyin' : 'Show Pinyin'}
          </button>
          <button
            type="button"
            id="popover-toggle-meaning"
            className={`btn btn-sm ${showMeaning ? 'btn-soft' : ''}`}
            onClick={() => setShowMeaning((v) => !v)}
          >
            {showMeaning ? <EyeOff size={15} /> : <Eye size={15} />}
            {showMeaning ? 'Hide Definition' : 'Show Definition'}
          </button>
        </div>

        {/* Revealed Phonetics & Meaning */}
        {(showZhuyin || showPinyin || showMeaning) && (
          <div className="popover-reveal-box stack" style={{ gap: 8, marginBottom: 16 }}>
            {(showZhuyin || showPinyin) && (
              <div>
                {showZhuyin && (
                  <div className="zhuyin-display">{zhuyin || '(No Zhuyin available)'}</div>
                )}
                {showPinyin && (
                  <div className="pinyin-display">{pinyin || '(No Pinyin available)'}</div>
                )}
              </div>
            )}
            {showMeaning && (
              <div style={{ fontSize: 15, color: 'var(--ink-primary)' }}>
                <div style={{ fontWeight: 600 }}>{meaning}</div>
                {vocabWord?.notes && (
                  <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                    Note: {vocabWord.notes}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!showZhuyin && !showPinyin && !showMeaning && (
          <div
            style={{
              fontSize: 13,
              color: 'var(--ink-muted)',
              background: 'var(--bg-elevated)',
              borderRadius: 10,
              padding: '10px 12px',
              marginBottom: 16,
            }}
          >
            Test your recall first, then tap the buttons above to reveal Zhuyin, Pinyin, or the English definition.
          </div>
        )}

        {/* Destination List Picker when word is not yet in any list */}
        {!vocabWord && lists.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <label htmlFor="popover-target-list" className="field-label">
              Save to Vocabulary List
            </label>
            <select
              id="popover-target-list"
              className="select"
              value={targetListId}
              onChange={(e) => setTargetListId(e.target.value)}
            >
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {sourceNameById.get(list.sourceId) ?? 'Source'} · {list.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Status Quick Actions */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
          }}
        >
          <button
            type="button"
            id="popover-mark-known"
            className={`btn btn-sm ${currentStatus === 'known' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => handleStatusAction('known')}
          >
            <CheckCircle2 size={15} />
            Mark Known
          </button>
          <button
            type="button"
            id="popover-mark-review"
            className={`btn btn-sm ${currentStatus === 'review' ? 'btn-review' : ''}`}
            onClick={() => handleStatusAction('review')}
          >
            <BookmarkPlus size={15} />
            Save Review
          </button>
          <button
            type="button"
            id="popover-mark-hard"
            className={`btn btn-sm ${currentStatus === 'hard' ? 'btn-hard' : ''}`}
            onClick={() => handleStatusAction('hard')}
          >
            <Flame size={15} />
            Flag Hard
          </button>
        </div>
      </div>
    </div>
  );
}
