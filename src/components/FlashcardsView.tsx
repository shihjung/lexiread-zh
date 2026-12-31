import { useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Languages,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { DeduplicatedWord, WordStatus } from '../types';
import { speakTaiwaneseMandarin } from '../utils/speech';

interface FlashcardsViewProps {
  reviewQueue: DeduplicatedWord[];
  speechRate: number;
  onUpdateStatusByHanzi: (hanzi: string, status: WordStatus) => void;
  onBulkMaster: (hanziList: string[]) => void;
  onNotify: (msg: string) => void;
}

type FilterTab = 'all' | 'review' | 'hard';

export function FlashcardsView({
  reviewQueue,
  speechRate,
  onUpdateStatusByHanzi,
  onBulkMaster,
  onNotify,
}: FlashcardsViewProps) {
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [sessionOrder, setSessionOrder] = useState<string[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showPinyin, setShowPinyin] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set());

  const hardCount = reviewQueue.filter((w) => w.status === 'hard').length;
  const reviewOnlyCount = reviewQueue.filter((w) => w.status === 'review').length;

  const filteredWords = useMemo(() => {
    if (filterTab === 'hard') return reviewQueue.filter((w) => w.status === 'hard');
    if (filterTab === 'review') return reviewQueue.filter((w) => w.status === 'review');
    return reviewQueue;
  }, [reviewQueue, filterTab]);

  const orderedDeck = useMemo(() => {
    const map = new Map(filteredWords.map((w) => [w.hanzi, w]));
    const validExisting = sessionOrder.filter((h) => map.has(h));
    const existingSet = new Set(validExisting);
    const additions = filteredWords.map((w) => w.hanzi).filter((h) => !existingSet.has(h));
    const combined = [...validExisting, ...additions];
    return combined.map((h) => map.get(h)!).filter(Boolean);
  }, [filteredWords, sessionOrder]);

  const currentCard = orderedDeck[0] ?? null;

  const listFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredWords;
    return filteredWords.filter(
      (w) =>
        w.hanzi.includes(q) ||
        w.zhuyin.includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
    );
  }, [filteredWords, searchQuery]);

  const handleCycleStillLearning = () => {
    if (!currentCard) return;
    if (currentCard.status !== 'review') {
      onUpdateStatusByHanzi(currentCard.hanzi, 'review');
    }
    const nextOrder = orderedDeck.map((w) => w.hanzi);
    const first = nextOrder.shift();
    if (first) nextOrder.push(first);
    setSessionOrder(nextOrder);
    setFlipped(false);
    setShowHint(false);
    onNotify(`"${currentCard.hanzi}" moved to the back of your review session`);
  };

  const handleFlagHard = () => {
    if (!currentCard) return;
    onUpdateStatusByHanzi(currentCard.hanzi, 'hard');
    const nextOrder = orderedDeck.map((w) => w.hanzi);
    const first = nextOrder.shift();
    if (first) nextOrder.push(first);
    setSessionOrder(nextOrder);
    setFlipped(false);
    setShowHint(false);
    onNotify(`"${currentCard.hanzi}" flagged as Hard for higher story priority`);
  };

  const handleMasterCard = () => {
    if (!currentCard) return;
    const hanzi = currentCard.hanzi;
    onUpdateStatusByHanzi(hanzi, 'known');
    setSessionOrder((prev) => prev.filter((h) => h !== hanzi));
    setFlipped(false);
    setShowHint(false);
    onNotify(`Mastered! "${hanzi}" moved to Known and removed from Review`);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!currentCard) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        speakTaiwaneseMandarin(currentCard.hanzi, speechRate);
      } else if (e.key === '1') {
        e.preventDefault();
        handleCycleStillLearning();
      } else if (e.key === '2') {
        e.preventDefault();
        handleFlagHard();
      } else if (e.key === '3') {
        e.preventDefault();
        handleMasterCard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const toggleBulkSelect = (hanzi: string) => {
    setSelectedForBulk((prev) => {
      const next = new Set(prev);
      if (next.has(hanzi)) next.delete(hanzi);
      else next.add(hanzi);
      return next;
    });
  };

  const handleBulkMasterSelected = () => {
    const targets = Array.from(selectedForBulk);
    if (targets.length === 0) return;
    onBulkMaster(targets);
    setSelectedForBulk(new Set());
    onNotify(`Marked ${targets.length} words as Mastered and removed from Review`);
  };

  return (
    <div className="stack" style={{ gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Flashcards & Review Queue</h1>
          <p className="page-subtitle">
            Review words saved from stories or flagged as Hard. Mastering a card moves it directly into your Known pool.
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="segmented" role="tablist" aria-label="Filter review queue">
          <button
            type="button"
            role="tab"
            id="flashcards-tab-all"
            aria-selected={filterTab === 'all'}
            className={`segmented-btn ${filterTab === 'all' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('all');
              setFlipped(false);
              setShowHint(false);
            }}
          >
            All ({reviewQueue.length})
          </button>
          <button
            type="button"
            role="tab"
            id="flashcards-tab-review"
            aria-selected={filterTab === 'review'}
            className={`segmented-btn ${filterTab === 'review' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('review');
              setFlipped(false);
              setShowHint(false);
            }}
          >
            Review ({reviewOnlyCount})
          </button>
          <button
            type="button"
            role="tab"
            id="flashcards-tab-hard"
            aria-selected={filterTab === 'hard'}
            className={`segmented-btn ${filterTab === 'hard' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('hard');
              setFlipped(false);
              setShowHint(false);
            }}
          >
            Hard ({hardCount})
          </button>
        </div>
      </div>

      {/* Interactive Flashcard Deck */}
      <section className="flashcard-stage">
        {currentCard ? (
          <>
            <div className="row-between" style={{ marginBottom: 10 }}>
              <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                Cards in queue: <strong>{orderedDeck.length}</strong> (click card or press Space to flip)
              </span>
              <button
                type="button"
                className={`btn btn-sm ${showPinyin ? 'btn-soft' : 'btn-ghost'}`}
                onClick={() => setShowPinyin((v) => !v)}
              >
                <Languages size={14} />
                {showPinyin ? 'Pinyin On' : 'Show Pinyin'}
              </button>
            </div>

            <div
              id="flashcard-interactive-card"
              className="flashcard-card"
              role="button"
              tabIndex={0}
              aria-label={`Flashcard ${currentCard.hanzi}, click to flip`}
              onClick={() => setFlipped((f) => !f)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setFlipped((f) => !f);
              }}
            >
              {/* Card Top Meta */}
              <div className="row-between">
                <div className="row" style={{ gap: 8 }}>
                  <span className={`tag ${currentCard.status === 'hard' ? 'tag-hard' : 'tag-review'}`}>
                    {currentCard.status === 'hard' ? 'Hard · High Story Priority' : 'Review'}
                  </span>
                  {currentCard.pos && <span className="tag">{currentCard.pos}</span>}
                </div>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {flipped ? 'Back · Meaning & Sources' : 'Front · Tap to Flip'}
                </span>
              </div>

              {/* Card Body */}
              <div style={{ textAlign: 'center', padding: '12px 0' }}>
                <div className="flashcard-hanzi">{currentCard.hanzi}</div>

                {!flipped && (
                  <div
                    className="row-wrap"
                    style={{ justifyContent: 'center', marginTop: 14 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      id="flashcard-play-audio"
                      className="btn btn-sm btn-soft"
                      onClick={() => speakTaiwaneseMandarin(currentCard.hanzi, speechRate)}
                    >
                      <Volume2 size={15} />
                      Play zh-TW Audio (A)
                    </button>
                    <button
                      type="button"
                      id="flashcard-toggle-hint"
                      className="btn btn-sm"
                      onClick={() => setShowHint((h) => !h)}
                    >
                      {showHint ? <EyeOff size={15} /> : <Eye size={15} />}
                      {showHint ? 'Hide Zhuyin Hint' : 'Zhuyin Hint'}
                    </button>
                  </div>
                )}

                {!flipped && showHint && (
                  <div style={{ marginTop: 14 }}>
                    <div className="zhuyin-display">{currentCard.zhuyin || '(No Zhuyin)'}</div>
                    {showPinyin && currentCard.pinyin && (
                      <div className="pinyin-display">{currentCard.pinyin}</div>
                    )}
                  </div>
                )}

                {flipped && (
                  <div
                    style={{
                      marginTop: 12,
                      paddingTop: 16,
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="zhuyin-display" style={{ fontSize: 22 }}>
                      {currentCard.zhuyin || '(No Zhuyin)'}
                    </div>
                    {showPinyin && currentCard.pinyin && (
                      <div className="pinyin-display" style={{ fontSize: 15 }}>
                        {currentCard.pinyin}
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 600,
                        marginTop: 12,
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {currentCard.meaning}
                    </div>
                    {currentCard.notes && (
                      <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 6 }}>
                        Note: {currentCard.notes}
                      </div>
                    )}
                    <div
                      className="row-wrap"
                      style={{ justifyContent: 'center', marginTop: 14 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn btn-sm btn-soft"
                        onClick={() => speakTaiwaneseMandarin(currentCard.hanzi, speechRate)}
                      >
                        <Volume2 size={15} />
                        Play Pronunciation
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Card Bottom Sources */}
              <div className="row-wrap" style={{ justifyContent: 'center', gap: 6 }}>
                {currentCard.memberships.map((m) => (
                  <span key={m.listId} className="tag">
                    {m.label}
                  </span>
                ))}
              </div>
            </div>

            {/* 3 Quick Review Action Buttons */}
            <div className="flashcard-actions">
              <button
                type="button"
                id="flashcard-still-learning"
                className="flashcard-action-btn still-learning"
                onClick={handleCycleStillLearning}
              >
                <span className="row" style={{ gap: 6 }}>
                  <RotateCcw size={16} />
                  Still Learning (1)
                </span>
                <small>Keep in Review · Cycle back</small>
              </button>

              <button
                type="button"
                id="flashcard-mark-hard"
                className="flashcard-action-btn mark-hard"
                onClick={handleFlagHard}
              >
                <span className="row" style={{ gap: 6 }}>
                  <Flame size={16} />
                  Hard (2)
                </span>
                <small>Prioritize heavily in stories</small>
              </button>

              <button
                type="button"
                id="flashcard-mark-mastered"
                className="flashcard-action-btn mastered"
                onClick={handleMasterCard}
              >
                <span className="row" style={{ gap: 6 }}>
                  <CheckCircle2 size={16} />
                  Mastered (3)
                </span>
                <small>Remove from Review · Mark Known</small>
              </button>
            </div>
          </>
        ) : (
          <div className="card card-padded" style={{ textAlign: 'center', padding: '52px 24px' }}>
            <Sparkles size={36} style={{ color: 'var(--accent-jade)', marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', fontSize: 19 }}>
              {filterTab === 'all' ? 'All caught up! Your review queue is empty.' : 'No cards in this filter'}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-secondary)' }}>
              Tap any word while reading or translating and choose &ldquo;Save Review&rdquo; or &ldquo;Flag Hard&rdquo; to add it here.
            </p>
          </div>
        )}
      </section>

      {/* Manageable Queue List View Below Deck */}
      <section className="card">
        <div
          className="row-between"
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
              Review Queue List ({listFiltered.length})
            </h2>
          </div>

          <div className="row-wrap" style={{ gap: 8 }}>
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
                className="input"
                style={{ paddingLeft: 32, minHeight: 36 }}
                placeholder="Search Hanzi, Zhuyin, meaning…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {selectedForBulk.size > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleBulkMasterSelected}
              >
                <CheckCheck size={15} />
                Mark Selected Mastered ({selectedForBulk.size})
              </button>
            )}
          </div>
        </div>

        {listFiltered.length > 0 ? (
          <div className="vocab-table-wrap">
            <table className="vocab-table">
              <thead>
                <tr>
                  <th style={{ width: 38 }}>Select</th>
                  <th>Traditional</th>
                  <th>Zhuyin{showPinyin ? ' / Pinyin' : ''}</th>
                  <th>Meaning</th>
                  <th>Sources</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {listFiltered.map((word) => (
                  <tr key={word.hanzi}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedForBulk.has(word.hanzi)}
                        onChange={() => toggleBulkSelect(word.hanzi)}
                        aria-label={`Select ${word.hanzi}`}
                      />
                    </td>
                    <td className="vocab-hanzi-cell">{word.hanzi}</td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--accent-jade)' }}>
                        {word.zhuyin}
                      </div>
                      {showPinyin && word.pinyin && (
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{word.pinyin}</div>
                      )}
                    </td>
                    <td>{word.meaning}</td>
                    <td>
                      <div className="row-wrap" style={{ gap: 4 }}>
                        {word.memberships.map((m) => (
                          <span key={m.listId} className="tag">
                            {m.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`tag ${word.status === 'hard' ? 'tag-hard' : 'tag-review'}`}>
                        {word.status === 'hard' ? 'Hard' : 'Review'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => speakTaiwaneseMandarin(word.hanzi, speechRate)}
                          title="Play pronunciation"
                        >
                          <Volume2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            onUpdateStatusByHanzi(
                              word.hanzi,
                              word.status === 'hard' ? 'review' : 'hard'
                            )
                          }
                        >
                          {word.status === 'hard' ? 'Move to Review' : 'Flag Hard'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-soft"
                          onClick={() => {
                            onUpdateStatusByHanzi(word.hanzi, 'known');
                            onNotify(`"${word.hanzi}" marked as Mastered`);
                          }}
                        >
                          Mastered
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: '28px 20px', textAlign: 'center', color: 'var(--ink-muted)', fontSize: 14 }}>
            No review words match your current filter.
          </div>
        )}
      </section>
    </div>
  );
}
