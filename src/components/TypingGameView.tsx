import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FastForward,
  Keyboard,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useTypingSentenceQueue } from '../hooks/useTypingSentenceQueue';
import type {
  AISettings,
  GrammarTarget,
  TypingDurationSeconds,
  TypingLeaderboardEntry,
  TypingSentence,
  TypingStruggleItem,
  VocabList,
  VocabSource,
} from '../types';
import {
  DACHEN_KEYBOARD_ROWS,
  evaluateZhuyinKeystroke,
  findNextTypableIndex,
  flattenSentenceToTypingChars,
  formatZhuyinKeySymbol,
  mapKeyEventToDachenSymbol,
  ZHUYIN_TO_US_KEYCAP,
  type TypedKeystroke,
  type TypingCharSlot,
} from '../utils/dachenZhuyin';
import { speakTaiwaneseMandarin } from '../utils/speech';
import {
  resolvePriorityGrammar,
  resolvePriorityVocab,
  type VocabPoolIndex,
} from '../utils/vocabPool';
import { PriorityFocusSelectors } from './PriorityFocusSelectors';
import { TypingLeaderboard } from './TypingLeaderboard';

function formatDurationBadge(seconds: TypingDurationSeconds): string {
  return `${Math.round(seconds / 60)} min`;
}

interface TypingGameViewProps {
  sources: VocabSource[];
  lists: VocabList[];
  grammar: GrammarTarget[];
  vocabIndex: VocabPoolIndex;
  settings: AISettings;
  struggleList: TypingStruggleItem[];
  leaderboard: TypingLeaderboardEntry[];
  onUpdateSettings: (patch: Partial<AISettings>) => void;
  onUpdateStruggleList: (updater: (prev: TypingStruggleItem[]) => TypingStruggleItem[]) => void;
  onAddLeaderboardEntry: (entry: TypingLeaderboardEntry) => void;
  onClearLeaderboard: () => void;
  onNotify: (msg: string) => void;
}

const DURATION_OPTIONS: { seconds: TypingDurationSeconds; label: string }[] = [
  { seconds: 60, label: '1 min' },
  { seconds: 120, label: '2 min' },
  { seconds: 180, label: '3 min' },
  { seconds: 300, label: '5 min' },
];

const MASTERY_STREAK_TARGET = 5;

type GamePhase = 'lobby' | 'playing' | 'summary';

interface RunSummaryData {
  durationSeconds: TypingDurationSeconds;
  elapsedSeconds: number;
  wpm: number;
  cpm: number;
  accuracy: number;
  charsTyped: number;
  wordsTyped: number;
  sentencesCompleted: number;
  skippedChars: number;
  correctKeystrokes: number;
  mistakeKeystrokes: number;
  guideMode: 'guide' | 'blind';
  isPersonalBest: boolean;
  addedToStruggle: string[];
  clearedFromStruggle: string[];
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function TypingGameView({
  sources,
  lists,
  grammar,
  vocabIndex,
  settings,
  struggleList,
  leaderboard,
  onUpdateSettings,
  onUpdateStruggleList,
  onAddLeaderboardEntry,
  onClearLeaderboard,
  onNotify,
}: TypingGameViewProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [durationSeconds, setDurationSeconds] = useState<TypingDurationSeconds>(120);
  const [showZhuyinGuide, setShowZhuyinGuide] = useState<boolean>(true);
  const [showKeyReference, setShowKeyReference] = useState<boolean>(true);
  const [unknownBudget, setUnknownBudget] = useState<number>(10);
  const [prioritizeReview, setPrioritizeReview] = useState<boolean>(true);

  // Active game runtime state
  const [secondsLeft, setSecondsLeft] = useState<number>(120);
  const [activeSentence, setActiveSentence] = useState<TypingSentence | null>(null);
  const [charSlots, setCharSlots] = useState<TypingCharSlot[]>([]);
  const [cursorIndex, setCursorIndex] = useState<number>(0);
  const [typedBuffer, setTypedBuffer] = useState<TypedKeystroke[]>([]);
  const [completedCharIndices, setCompletedCharIndices] = useState<Set<number>>(() => new Set());
  const [skippedCharIndices, setSkippedCharIndices] = useState<Set<number>>(() => new Set());

  // Per-session counters
  const [charsTyped, setCharsTyped] = useState<number>(0);
  const [wordsTyped, setWordsTyped] = useState<number>(0);
  const [sentencesCompleted, setSentencesCompleted] = useState<number>(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState<number>(0);
  const [mistakeKeystrokes, setMistakeKeystrokes] = useState<number>(0);
  const [lastClearedBanner, setLastClearedBanner] = useState<string | null>(null);
  const [summary, setSummary] = useState<RunSummaryData | null>(null);

  // Mutable refs for clean, lag-free keydown + timer callbacks
  const startedAtRef = useRef<number>(0);
  const wordHadErrorOrSkipRef = useRef<Set<number>>(new Set());
  const sessionAddedStruggleRef = useRef<Set<string>>(new Set());
  const sessionClearedStruggleRef = useRef<Set<string>>(new Set());
  const struggleListRef = useRef<TypingStruggleItem[]>(struggleList);

  useEffect(() => {
    struggleListRef.current = struggleList;
  }, [struggleList]);

  const statsRef = useRef({
    charsTyped: 0,
    wordsTyped: 0,
    sentencesCompleted: 0,
    skippedCount: 0,
    correctKeystrokes: 0,
    mistakeKeystrokes: 0,
  });

  const buildBatchRequest = useCallback(() => {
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
    return {
      count: 12,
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
      struggleWords: struggleListRef.current,
    };
  }, [
    settings.priorityVocabTargets,
    settings.priorityGrammarTargets,
    vocabIndex,
    sources,
    lists,
    grammar,
    unknownBudget,
    prioritizeReview,
  ]);

  const contextFingerprint = useMemo(
    () =>
      [
        settings.mode,
        vocabIndex.activePoolSet.size,
        grammar.filter((g) => g.enabled).length,
        settings.priorityVocabTargets.join(','),
        settings.priorityGrammarTargets.join(','),
        unknownBudget,
      ].join('|'),
    [
      settings.mode,
      vocabIndex.activePoolSet.size,
      grammar,
      settings.priorityVocabTargets,
      settings.priorityGrammarTargets,
      unknownBudget,
    ]
  );

  const {
    bufferedCount,
    isInitialLoading,
    isRefilling,
    error: queueError,
    ensureInitialBuffer,
    advanceSentence,
    refreshBuffer,
  } = useTypingSentenceQueue({
    buildRequest: buildBatchRequest,
    settings,
    contextFingerprint,
    isPlaying: phase === 'playing',
  });

  // Pre-buffer sentences automatically when entering lobby so pressing Start has 0ms delay
  useEffect(() => {
    if (phase === 'lobby' && bufferedCount === 0 && !isInitialLoading && !queueError) {
      void ensureInitialBuffer();
    }
  }, [phase, bufferedCount, isInitialLoading, queueError, ensureInitialBuffer]);

  const loadSentenceIntoStage = useCallback(
    (sentence: TypingSentence | null) => {
      setActiveSentence(sentence);
      setTypedBuffer([]);
      setCompletedCharIndices(new Set());
      setSkippedCharIndices(new Set());
      wordHadErrorOrSkipRef.current = new Set();

      if (!sentence) {
        setCharSlots([]);
        setCursorIndex(0);
        return;
      }

      const slots = flattenSentenceToTypingChars(sentence, vocabIndex.byHanzi);
      setCharSlots(slots);
      const firstTypable = findNextTypableIndex(slots, 0);
      setCursorIndex(firstTypable >= 0 ? firstTypable : 0);
    },
    [vocabIndex.byHanzi]
  );

  const finishGame = useCallback(
    (endedEarly = false) => {
      const now = Date.now();
      const rawElapsed = Math.max(1, (now - startedAtRef.current) / 1000);
      const effectiveSeconds = endedEarly ? Math.min(durationSeconds, rawElapsed) : durationSeconds;
      const minutes = Math.max(1 / 60, effectiveSeconds / 60);

      const snap = statsRef.current;
      const totalKeys = snap.correctKeystrokes + snap.mistakeKeystrokes;
      const accuracy =
        totalKeys > 0 ? Math.round((snap.correctKeystrokes / totalKeys) * 100) : 100;
      const wpm = Math.round(snap.wordsTyped / minutes);
      const cpm = Math.round(snap.charsTyped / minutes);
      const guideMode: 'guide' | 'blind' = showZhuyinGuide ? 'guide' : 'blind';

      const prevBest = leaderboard
        .filter((e) => e.durationSeconds === durationSeconds)
        .reduce((max, e) => Math.max(max, e.wpm), 0);
      const isPersonalBest = !endedEarly && snap.charsTyped > 0 && wpm > prevBest;

      if (!endedEarly && snap.charsTyped > 0) {
        onAddLeaderboardEntry({
          id: `run-${now}`,
          durationSeconds,
          wpm,
          accuracy,
          charsTyped: snap.charsTyped,
          wordsTyped: snap.wordsTyped,
          sentencesCompleted: snap.sentencesCompleted,
          skippedCount: snap.skippedCount,
          guideMode,
          createdAt: now,
        });
      }

      setSummary({
        durationSeconds,
        elapsedSeconds: Math.round(effectiveSeconds),
        wpm,
        cpm,
        accuracy,
        charsTyped: snap.charsTyped,
        wordsTyped: snap.wordsTyped,
        sentencesCompleted: snap.sentencesCompleted,
        skippedChars: snap.skippedCount,
        correctKeystrokes: snap.correctKeystrokes,
        mistakeKeystrokes: snap.mistakeKeystrokes,
        guideMode,
        isPersonalBest,
        addedToStruggle: Array.from(sessionAddedStruggleRef.current),
        clearedFromStruggle: Array.from(sessionClearedStruggleRef.current),
      });
      setPhase('summary');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [durationSeconds, showZhuyinGuide, leaderboard, onAddLeaderboardEntry]
  );

  // Countdown timer tick while playing
  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = window.setInterval(() => {
      const elapsed = (Date.now() - startedAtRef.current) / 1000;
      const remaining = Math.max(0, durationSeconds - elapsed);
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(interval);
        finishGame(false);
      }
    }, 150);
    return () => window.clearInterval(interval);
  }, [phase, durationSeconds, finishGame]);

  const handleStartGame = async () => {
    const readyQueue = await ensureInitialBuffer();
    if (readyQueue.length === 0) {
      onNotify('Unable to buffer sentences yet — please check your API settings or try again.');
      return;
    }

    // Reset all counters
    statsRef.current = {
      charsTyped: 0,
      wordsTyped: 0,
      sentencesCompleted: 0,
      skippedCount: 0,
      correctKeystrokes: 0,
      mistakeKeystrokes: 0,
    };
    setCharsTyped(0);
    setWordsTyped(0);
    setSentencesCompleted(0);
    setCorrectKeystrokes(0);
    setMistakeKeystrokes(0);
    setLastClearedBanner(null);
    sessionAddedStruggleRef.current = new Set();
    sessionClearedStruggleRef.current = new Set();
    setSummary(null);

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    loadSentenceIntoStage(readyQueue[0]);
    startedAtRef.current = Date.now();
    setSecondsLeft(durationSeconds);
    setPhase('playing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  /** Record a skipped character/word into the persistent Struggle List (resetting streak to 0) */
  const recordWordStruggleSkip = useCallback(
    (slot: TypingCharSlot) => {
      const targetWord = slot.wordHanzi || slot.char;
      const targetZhuyin = slot.wordZhuyin || slot.syllable?.display || '';
      sessionAddedStruggleRef.current.add(targetWord);
      sessionClearedStruggleRef.current.delete(targetWord);

      onUpdateStruggleList((prev) => {
        const idx = prev.findIndex((item) => item.word === targetWord);
        const now = Date.now();
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            streak: 0,
            skippedCount: updated[idx].skippedCount + 1,
            updatedAt: now,
          };
          return updated;
        }
        return [
          {
            word: targetWord,
            zhuyin: targetZhuyin,
            meaning: slot.wordMeaning,
            streak: 0,
            skippedCount: 1,
            updatedAt: now,
          },
          ...prev,
        ];
      });
    },
    [onUpdateStruggleList]
  );

  /** Reset streak to 0 if the learner makes a mistake on a word already in the Struggle List */
  const resetStruggleStreakIfTracked = useCallback(
    (wordHanzi: string) => {
      if (!struggleListRef.current.some((s) => s.word === wordHanzi)) return;
      onUpdateStruggleList((prev) =>
        prev.map((item) =>
          item.word === wordHanzi ? { ...item, streak: 0, updatedAt: Date.now() } : item
        )
      );
    },
    [onUpdateStruggleList]
  );

  /** Increment streak on a clean (0 mistakes, 0 skips) word completion; clear from Struggle List at 5! */
  const recordCleanWordCompletion = useCallback(
    (wordHanzi: string) => {
      const tracked = struggleListRef.current.find((s) => s.word === wordHanzi);
      if (!tracked) return;

      const nextStreak = tracked.streak + 1;
      if (nextStreak >= MASTERY_STREAK_TARGET) {
        sessionClearedStruggleRef.current.add(wordHanzi);
        setLastClearedBanner(`Mastered "${wordHanzi}" (5/5 streak) — cleared from Struggle List!`);
        window.setTimeout(() => setLastClearedBanner(null), 3500);
        onUpdateStruggleList((prev) => prev.filter((item) => item.word !== wordHanzi));
      } else {
        onUpdateStruggleList((prev) =>
          prev.map((item) =>
            item.word === wordHanzi
              ? { ...item, streak: nextStreak, updatedAt: Date.now() }
              : item
          )
        );
      }
    },
    [onUpdateStruggleList]
  );

  const advanceCursorOrSentence = useCallback(
    (fromIdx: number, slots: TypingCharSlot[]) => {
      const nextIdx = findNextTypableIndex(slots, fromIdx + 1);
      if (nextIdx >= 0) {
        setCursorIndex(nextIdx);
        setTypedBuffer([]);
        return;
      }
      // Entire sentence completed! Increment counter and immediately advance to next buffered sentence
      statsRef.current.sentencesCompleted += 1;
      setSentencesCompleted(statsRef.current.sentencesCompleted);
      const nextSent = advanceSentence();
      loadSentenceIntoStage(nextSent);
    },
    [advanceSentence, loadSentenceIntoStage]
  );

  /** Skip ONLY the current character (Esc / Tab / Skip button) and record its word in the Struggle List */
  const handleSkipCurrentChar = useCallback(() => {
    if (phase !== 'playing') return;
    const slot = charSlots[cursorIndex];
    if (!slot || slot.isPunctuation) return;

    wordHadErrorOrSkipRef.current.add(slot.wordIndex);
    recordWordStruggleSkip(slot);

    statsRef.current.skippedCount += 1;
    setSkippedCharIndices((prev) => new Set(prev).add(cursorIndex));

    advanceCursorOrSentence(cursorIndex, charSlots);
  }, [phase, charSlots, cursorIndex, recordWordStruggleSkip, advanceCursorOrSentence]);

  // If background refill delivers a sentence while activeSentence was momentarily empty, load it right away
  useEffect(() => {
    if (phase === 'playing' && !activeSentence && bufferedCount > 0) {
      void ensureInitialBuffer().then((q) => {
        if (q[0]) loadSentenceIntoStage(q[0]);
      });
    }
  }, [phase, activeSentence, bufferedCount, ensureInitialBuffer, loadSentenceIntoStage]);

  // Raw physical US keyboard listener (Dachen Zhuyin mapping, Backspace, Esc/Tab skip)
  useEffect(() => {
    if (phase !== 'playing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing inside an input/textarea or if modifier keys are held
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Never allow Space, Tab, or Escape to scroll the viewport or click a focused button during timed play
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Tab' || e.key === 'Escape') {
        e.preventDefault();
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
      }

      const slot = charSlots[cursorIndex];
      if (!slot || slot.isPunctuation || !slot.syllable) return;

      // Skip current character on Escape or Tab
      if (e.key === 'Escape' || e.key === 'Tab') {
        handleSkipCurrentChar();
        return;
      }

      // Backspace deletes last typed Zhuyin symbol
      if (e.key === 'Backspace') {
        e.preventDefault();
        setTypedBuffer((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
        return;
      }

      const mappedSymbol = mapKeyEventToDachenSymbol(e);
      if (mappedSymbol === null) return;

      // Prevent mapped Dachen keys from triggering browser quick-find (/) or scrolling
      e.preventDefault();

      const evaluation = evaluateZhuyinKeystroke(
        typedBuffer,
        mappedSymbol,
        slot.syllable.expectedKeys
      );

      if (evaluation.isCorrectKeystroke) {
        statsRef.current.correctKeystrokes += 1;
        setCorrectKeystrokes(statsRef.current.correctKeystrokes);
      } else {
        statsRef.current.mistakeKeystrokes += 1;
        setMistakeKeystrokes(statsRef.current.mistakeKeystrokes);
        wordHadErrorOrSkipRef.current.add(slot.wordIndex);
        resetStruggleStreakIfTracked(slot.wordHanzi);
      }

      if (evaluation.charCompleted) {
        statsRef.current.charsTyped += 1;
        setCharsTyped(statsRef.current.charsTyped);
        setCompletedCharIndices((prev) => new Set(prev).add(cursorIndex));

        if (slot.isLastCharOfWord) {
          const hadIssue = wordHadErrorOrSkipRef.current.has(slot.wordIndex);
          if (!hadIssue) {
            statsRef.current.wordsTyped += 1;
            setWordsTyped(statsRef.current.wordsTyped);
            recordCleanWordCompletion(slot.wordHanzi);
          } else {
            // Still count word completion toward words typed if not skipped (mistake corrected via Backspace)
            const wordWasSkipped = charSlots.some(
              (s, idx) => s.wordIndex === slot.wordIndex && skippedCharIndices.has(idx)
            );
            if (!wordWasSkipped) {
              statsRef.current.wordsTyped += 1;
              setWordsTyped(statsRef.current.wordsTyped);
            }
          }
        }

        advanceCursorOrSentence(cursorIndex, charSlots);
      } else {
        setTypedBuffer(evaluation.nextTyped);
      }
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    phase,
    charSlots,
    cursorIndex,
    typedBuffer,
    skippedCharIndices,
    handleSkipCurrentChar,
    resetStruggleStreakIfTracked,
    recordCleanWordCompletion,
    advanceCursorOrSentence,
  ]);

  // Dedicated stable guard so Space (Tone 1) NEVER scrolls the page on keydown/keypress/keyup during play
  useEffect(() => {
    if (phase !== 'playing') return;
    const blockSpaceScroll = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', blockSpaceScroll, { capture: true });
    window.addEventListener('keypress', blockSpaceScroll, { capture: true });
    window.addEventListener('keyup', blockSpaceScroll, { capture: true });
    return () => {
      window.removeEventListener('keydown', blockSpaceScroll, { capture: true });
      window.removeEventListener('keypress', blockSpaceScroll, { capture: true });
      window.removeEventListener('keyup', blockSpaceScroll, { capture: true });
    };
  }, [phase]);

  const activeSlot = charSlots[cursorIndex];
  const hasTypedError = typedBuffer.some((k) => !k.correct);
  const nextExpectedSymbol =
    !hasTypedError && activeSlot?.syllable
      ? activeSlot.syllable.expectedKeys[typedBuffer.length]
      : undefined;
  const nextExpectedKeycap = nextExpectedSymbol
    ? ZHUYIN_TO_US_KEYCAP[nextExpectedSymbol]
    : undefined;

  const activeStruggleEntry = activeSlot
    ? struggleList.find((s) => s.word === activeSlot.wordHanzi)
    : undefined;

  // Live metrics while playing
  const liveElapsedMinutes =
    phase === 'playing' ? Math.max(5 / 60, (durationSeconds - secondsLeft) / 60) : 1;
  const liveWpm = Math.round(wordsTyped / liveElapsedMinutes);
  const totalKeystrokes = correctKeystrokes + mistakeKeystrokes;
  const liveAccuracy =
    totalKeystrokes > 0 ? Math.round((correctKeystrokes / totalKeystrokes) * 100) : 100;

  const fullSentencePlainText = useMemo(
    () => (activeSentence ? activeSentence.tokens.map((t) => t.text).join('') : ''),
    [activeSentence]
  );

  return (
    <div>
      {phase !== 'playing' && (
        <div className="page-header">
          <div>
            <h1 className="page-title">Learn to Type (Zhuyin · 注音打字)</h1>
            <p className="page-subtitle">
              Build Taiwanese Mandarin touch-typing fluency with built-in Dachen US keyboard mapping, live keystroke feedback, and automatic Struggle List drilling.
            </p>
          </div>
        </div>
      )}

      {/* ==================== LOBBY PHASE ==================== */}
      {phase === 'lobby' && (
        <div className="two-col-layout">
          {/* Left: Game Setup & LexiRead Filters */}
          <aside className="stack">
            <div className="card card-padded stack" style={{ gap: 15 }}>
              {/* Active Pool & Struggle Snapshot */}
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
                    Active Known Pool
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent-jade)' }}>
                    {vocabIndex.activePoolSet.size}{' '}
                    <span style={{ fontSize: 12.5, fontWeight: 500 }}>unique words</span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>Struggle List</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--status-hard)' }}>
                    {struggleList.length}
                  </div>
                </div>
              </div>

              {/* Duration Selector */}
              <div>
                <span className="field-label">Timed Duration</span>
                <div className="segmented" style={{ width: '100%' }}>
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.seconds}
                      type="button"
                      id={`typing-duration-${opt.seconds}`}
                      className={`segmented-btn ${durationSeconds === opt.seconds ? 'active' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => setDurationSeconds(opt.seconds)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Display Mode Toggle: Hanzi + Zhuyin Guide vs Hanzi Only */}
              <div>
                <span className="field-label">Prompt Display Mode</span>
                <div className="segmented" style={{ width: '100%' }}>
                  <button
                    type="button"
                    id="typing-mode-guide"
                    className={`segmented-btn ${showZhuyinGuide ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setShowZhuyinGuide(true)}
                  >
                    <Eye size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    Hanzi + Zhuyin Guide
                  </button>
                  <button
                    type="button"
                    id="typing-mode-blind"
                    className={`segmented-btn ${!showZhuyinGuide ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setShowZhuyinGuide(false)}
                  >
                    <EyeOff size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                    Hanzi Only (Recall)
                  </button>
                </div>
              </div>

              {/* Vocab & Grammar Focus Selectors (shared with Reader/Translator) */}
              <PriorityFocusSelectors
                sources={sources}
                lists={lists}
                grammar={grammar}
                vocabIndex={vocabIndex}
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                idPrefix="typing"
              />

              {/* Unknown Word Budget Slider */}
              <div>
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <label htmlFor="typing-unknown-budget" className="field-label" style={{ margin: 0 }}>
                    Near-Term i+1 Unknown Budget
                  </label>
                  <span className="tag tag-unknown">~{unknownBudget}% new</span>
                </div>
                <input
                  id="typing-unknown-budget"
                  type="range"
                  min={5}
                  max={20}
                  step={1}
                  value={unknownBudget}
                  onChange={(e) => setUnknownBudget(Number(e.target.value))}
                />
              </div>

              {/* Prioritize Review & Hard Words */}
              <div
                className="row-between"
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Include Review & Hard Words</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    Plus automatic boost for Struggle List words
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prioritizeReview}
                  aria-label="Include Review and Hard Words"
                  className="toggle-switch"
                  onClick={() => setPrioritizeReview((v) => !v)}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {/* Buffer Status & Start Button */}
              <div
                className="row-between"
                style={{
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  fontSize: 12.5,
                  color: 'var(--ink-secondary)',
                }}
              >
                <span className="row" style={{ gap: 6 }}>
                  {isInitialLoading ? (
                    <>
                      <Loader2 size={14} className="spin" />
                      Pre-generating sentence batch…
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} style={{ color: 'var(--accent-jade)' }} />
                      {bufferedCount > 0
                        ? `${bufferedCount} sentences buffered (0ms delay)`
                        : 'Ready to pre-generate batch'}
                    </>
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  style={{ padding: '4px 8px', minHeight: 28 }}
                  onClick={() => void refreshBuffer()}
                  disabled={isInitialLoading}
                  title="Generate a fresh batch of sentences"
                >
                  <RefreshCw size={13} />
                </button>
              </div>

              {queueError && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--status-hard-bg)',
                    color: 'var(--status-hard)',
                    fontSize: 12.5,
                  }}
                >
                  {queueError}
                </div>
              )}

              <button
                type="button"
                id="typing-start-btn"
                className="btn btn-primary"
                style={{ width: '100%', minHeight: 46, fontSize: 15 }}
                onClick={() => void handleStartGame()}
                disabled={isInitialLoading}
              >
                {isInitialLoading ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Preparing {formatDurationBadge(durationSeconds)} Session…
                  </>
                ) : (
                  <>
                    <Play size={17} />
                    Start {formatDurationBadge(durationSeconds)} Zhuyin Typing
                  </>
                )}
              </button>
            </div>

            {/* Quick Dachen Tone Key Legend */}
            <div className="card card-padded stack" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 6, fontWeight: 700, fontSize: 14 }}>
                <Keyboard size={15} style={{ color: 'var(--accent-jade)' }} />
                Built-In Dachen (大千) US Mac Controls
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                Keep your Mac on standard <strong>US English</strong> — LexiRead maps physical keys to Zhuyin directly in strict order:{' '}
                <strong>initial → medial → final → tone</strong>.
              </p>
              <div className="row-wrap" style={{ gap: 6 }}>
                <span className="tag">Tone 1: Space</span>
                <span className="tag">Tone 2 (ˊ): 6</span>
                <span className="tag">Tone 3 (ˇ): 3</span>
                <span className="tag">Tone 4 (ˋ): 4</span>
                <span className="tag">Neutral (˙): 7</span>
                <span className="tag tag-review">Skip Char: Esc / Tab</span>
              </div>
            </div>
          </aside>

          {/* Right: Struggle List + Personal Leaderboard */}
          <section className="stack" style={{ gap: 18 }}>
            {/* Struggle List Card */}
            <div className="card card-padded stack" style={{ gap: 12 }}>
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="row" style={{ gap: 8 }}>
                  <AlertTriangle size={17} style={{ color: 'var(--status-hard)' }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15.5 }}>
                      Struggle List ({struggleList.length})
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      Skipped words appear more frequently in new sentences · type cleanly 5× in a row to clear
                    </div>
                  </div>
                </div>
              </div>

              {struggleList.length === 0 ? (
                <div
                  style={{
                    padding: '18px 14px',
                    borderRadius: 12,
                    background: 'var(--bg-elevated)',
                    border: '1px dashed var(--border-strong)',
                    fontSize: 13.5,
                    color: 'var(--ink-muted)',
                    textAlign: 'center',
                  }}
                >
                  Your Struggle List is empty. Press <strong>Esc</strong> or <strong>Tab</strong> during a game to skip a tricky character and drill its word here.
                </div>
              ) : (
                <div className="struggle-grid">
                  {struggleList.map((item) => (
                    <div key={item.word} className="struggle-card">
                      <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>
                            {item.word}
                          </div>
                          <div style={{ fontSize: 13, color: 'var(--accent-jade)', marginTop: 2 }}>
                            {item.zhuyin}
                          </div>
                          {item.meaning && (
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                              {item.meaning}
                            </div>
                          )}
                        </div>
                        <div className="row" style={{ gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
                            aria-label={`Pronounce ${item.word}`}
                            onClick={() => speakTaiwaneseMandarin(item.word, settings.speechRate)}
                          >
                            <Volume2 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
                            aria-label={`Remove ${item.word} from Struggle List`}
                            onClick={() =>
                              onUpdateStruggleList((prev) =>
                                prev.filter((s) => s.word !== item.word)
                              )
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <div style={{ marginTop: 10 }}>
                        <div className="row-between" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 4 }}>
                          <span>Mastery streak</span>
                          <strong style={{ color: 'var(--accent-jade)' }}>
                            {item.streak} / {MASTERY_STREAK_TARGET}
                          </strong>
                        </div>
                        <div className="struggle-streak-bar">
                          {Array.from({ length: MASTERY_STREAK_TARGET }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`struggle-streak-pip ${idx < item.streak ? 'filled' : ''}`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Personal Leaderboard */}
            <TypingLeaderboard
              entries={leaderboard}
              selectedDurationFilter={durationSeconds}
              onClearHistory={() => {
                onClearLeaderboard();
                onNotify('Cleared personal typing leaderboard');
              }}
            />
          </section>
        </div>
      )}

      {/* ==================== ACTIVE GAMEPLAY PHASE ==================== */}
      {phase === 'playing' && (
        <div className="stack" style={{ gap: 12, maxWidth: 960, margin: '0 auto' }}>
          {/* Top HUD */}
          <div className="card typing-hud" style={{ padding: '10px 16px' }}>
            <div className="row-wrap" style={{ gap: 16 }}>
              <div className={`typing-timer ${secondsLeft <= 10 ? 'urgent' : ''}`}>
                <Clock size={18} />
                <span id="typing-timer-display">{formatClock(secondsLeft)}</span>
              </div>

              <div className="typing-stat-pill">
                <span className="typing-stat-label">WPM</span>
                <strong id="typing-live-wpm">{liveWpm}</strong>
              </div>

              <div className="typing-stat-pill">
                <span className="typing-stat-label">Accuracy</span>
                <strong id="typing-live-accuracy">{liveAccuracy}%</strong>
              </div>

              <div className="typing-stat-pill">
                <span className="typing-stat-label">Chars</span>
                <strong id="typing-live-chars">{charsTyped}</strong>
              </div>

              <div className="typing-stat-pill">
                <span className="typing-stat-label">Sentences</span>
                <strong>{sentencesCompleted}</strong>
              </div>
            </div>

            <div className="row-wrap" style={{ gap: 8 }}>
              <button
                type="button"
                id="typing-ingame-guide-toggle"
                className={`btn btn-sm ${showZhuyinGuide ? 'btn-soft' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowZhuyinGuide((v) => !v)}
              >
                {showZhuyinGuide ? <Eye size={14} /> : <EyeOff size={14} />}
                {showZhuyinGuide ? 'Guide On' : 'Hanzi Only'}
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  fullSentencePlainText &&
                  speakTaiwaneseMandarin(fullSentencePlainText, settings.speechRate)
                }
                title="Listen in Taiwanese Mandarin (zh-TW)"
              >
                <Volume2 size={14} />
                Listen
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => finishGame(true)}
              >
                End Early
              </button>
            </div>
          </div>

          {lastClearedBanner && (
            <div
              className="row"
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                background: 'var(--accent-jade-soft)',
                color: 'var(--accent-jade)',
                fontWeight: 600,
                fontSize: 13.5,
                gap: 8,
              }}
            >
              <CheckCircle2 size={16} />
              {lastClearedBanner}
            </div>
          )}

          {/* Main Typing Stage */}
          <div className="card card-padded typing-stage">
            {activeSentence && charSlots.length > 0 ? (
              <>
                {/* Struggle Word Indicator */}
                <div className="row-between" style={{ width: '100%', minHeight: 26 }}>
                  <div className="row" style={{ gap: 8 }}>
                    {activeStruggleEntry && (
                      <span className="tag tag-hard">
                        Struggle Drill: {activeStruggleEntry.word} ({activeStruggleEntry.streak}/{MASTERY_STREAK_TARGET})
                      </span>
                    )}
                    {activeSlot?.wordMeaning && showZhuyinGuide && (
                      <span className="tag">
                        {activeSlot.wordHanzi}: {activeSlot.wordMeaning}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {isRefilling
                      ? 'Refilling queue in background…'
                      : `${bufferedCount} sentence${bufferedCount === 1 ? '' : 's'} queued`}
                  </span>
                </div>

                {/* Sentence Characters Display */}
                <div className="typing-sentence-row" aria-live="polite">
                  {charSlots.map((slot, idx) => {
                    const isCurrent = idx === cursorIndex;
                    const isDone = completedCharIndices.has(idx);
                    const isSkipped = skippedCharIndices.has(idx);

                    if (slot.isPunctuation) {
                      return (
                        <span key={slot.id} className="typing-char-punct">
                          {slot.char}
                        </span>
                      );
                    }

                    return (
                      <span
                        key={slot.id}
                        className={[
                          'typing-char-cell',
                          isCurrent ? 'current' : '',
                          isDone ? 'completed' : '',
                          isSkipped ? 'skipped' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {showZhuyinGuide && (
                          <span className="typing-char-guide">
                            {slot.syllable?.display ?? ''}
                          </span>
                        )}
                        <span className="typing-char-hanzi">{slot.char}</span>
                      </span>
                    );
                  })}
                </div>

                {/* English Translation Caption (subtle) */}
                {activeSentence.english && (
                  <div style={{ fontSize: 13.5, color: 'var(--ink-muted)', textAlign: 'center' }}>
                    {activeSentence.english}
                  </div>
                )}

                {/* Active Character Live Zhuyin Input Feedback Box */}
                <div className="typing-input-panel">
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 6 }}>
                    Typing:{' '}
                    <strong style={{ color: 'var(--ink-primary)', fontSize: 15 }}>
                      {activeSlot?.char ?? ''}
                    </strong>
                    {showZhuyinGuide && nextExpectedSymbol && nextExpectedKeycap && (
                      <span style={{ marginLeft: 12 }}>
                        Next key:{' '}
                        <kbd className="typing-kbd">{nextExpectedKeycap}</kbd>{' '}
                        <span style={{ color: 'var(--accent-jade)', fontWeight: 600 }}>
                          ({nextExpectedSymbol === ' ' ? 'Tone 1' : nextExpectedSymbol})
                        </span>
                      </span>
                    )}
                    {hasTypedError && (
                      <span style={{ marginLeft: 12, color: '#c93b2b', fontWeight: 600 }}>
                        Press Backspace to fix
                      </span>
                    )}
                  </div>

                  <div
                    id="typing-zhuyin-buffer"
                    className={`typing-zhuyin-box ${hasTypedError ? 'has-error' : ''}`}
                    aria-label="Typed Zhuyin symbols"
                  >
                    {typedBuffer.length === 0 ? (
                      <span style={{ color: 'var(--ink-muted)', fontSize: 14, fontWeight: 400 }}>
                        Type Zhuyin on your US keyboard…
                      </span>
                    ) : (
                      typedBuffer.map((item, idx) => (
                        <span
                          key={idx}
                          className={item.correct ? 'zhuyin-sym-correct' : 'zhuyin-sym-wrong'}
                        >
                          {formatZhuyinKeySymbol(item.symbol)}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Controls Strip */}
                <div className="row-between" style={{ width: '100%', flexWrap: 'wrap', gap: 10 }}>
                  <div className="row-wrap" style={{ gap: 8, fontSize: 12, color: 'var(--ink-muted)' }}>
                    <span>
                      <kbd className="typing-kbd">Space</kbd> Tone 1
                    </span>
                    <span>
                      <kbd className="typing-kbd">6</kbd> ˊ
                    </span>
                    <span>
                      <kbd className="typing-kbd">3</kbd> ˇ
                    </span>
                    <span>
                      <kbd className="typing-kbd">4</kbd> ˋ
                    </span>
                    <span>
                      <kbd className="typing-kbd">7</kbd> ˙
                    </span>
                    <span>
                      <kbd className="typing-kbd">⌫</kbd> Backspace
                    </span>
                  </div>

                  <button
                    type="button"
                    id="typing-skip-char-btn"
                    className="btn btn-sm"
                    onClick={handleSkipCurrentChar}
                    title="Skip only this character and add its word to your Struggle List"
                  >
                    <FastForward size={14} />
                    Skip Character (Esc / Tab)
                  </button>
                </div>
              </>
            ) : (
              <div className="row" style={{ padding: 36, gap: 10, color: 'var(--ink-muted)' }}>
                <Loader2 size={18} className="spin" />
                Loading next Taiwanese Mandarin sentence…
              </div>
            )}
          </div>

          {/* Collapsible Dachen Physical Keyboard Visual Reference */}
          <div className="card card-padded stack" style={{ gap: 10 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                <Keyboard size={15} style={{ color: 'var(--accent-jade)' }} />
                Dachen (大千) US Keyboard Reference
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setShowKeyReference((v) => !v)}
              >
                {showKeyReference ? 'Hide Keyboard' : 'Show Keyboard'}
              </button>
            </div>

            {showKeyReference && (
              <div className="dachen-kb">
                {DACHEN_KEYBOARD_ROWS.map((row, rowIdx) => (
                  <div
                    key={row.rowName}
                    className="dachen-kb-row"
                    style={{ paddingLeft: rowIdx * 12 }}
                  >
                    {row.keys.map((k) => {
                      const isTargetKey =
                        showZhuyinGuide &&
                        !hasTypedError &&
                        nextExpectedSymbol !== undefined &&
                        nextExpectedSymbol === k.zhuyin;
                      return (
                        <div
                          key={k.usKey}
                          className={[
                            'dachen-key',
                            k.isTone ? 'tone-key' : '',
                            isTargetKey ? 'highlight' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          <span className="dachen-key-us">{k.usKey}</span>
                          <span className="dachen-key-zy">{k.zhuyin}</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
                <div className="dachen-kb-row" style={{ justifyContent: 'center' }}>
                  <div
                    className={[
                      'dachen-key',
                      'space-key',
                      'tone-key',
                      showZhuyinGuide && !hasTypedError && nextExpectedSymbol === ' '
                        ? 'highlight'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <span className="dachen-key-us">Space</span>
                    <span className="dachen-key-zy">Tone 1 (一聲)</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== END-OF-RUN SUMMARY PHASE ==================== */}
      {phase === 'summary' && summary && (
        <div className="stack" style={{ gap: 18, maxWidth: 820, margin: '0 auto' }}>
          <div className="card card-padded stack" style={{ gap: 18 }}>
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <h2 style={{ margin: 0, fontSize: 22 }}>Session Complete</h2>
                  {summary.isPersonalBest && (
                    <span className="tag tag-known" style={{ fontWeight: 700 }}>
                      <Award size={13} style={{ marginRight: 4 }} />
                      New Personal Best!
                    </span>
                  )}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--ink-muted)' }}>
                  {formatDurationBadge(summary.durationSeconds)} timed run ·{' '}
                  {summary.guideMode === 'guide' ? 'Hanzi + Zhuyin Guide' : 'Hanzi Only (Recall)'}
                </p>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  id="typing-play-again-btn"
                  className="btn btn-primary"
                  onClick={() => void handleStartGame()}
                >
                  <RotateCcw size={15} />
                  Play Again
                </button>
                <button
                  type="button"
                  id="typing-back-lobby-btn"
                  className="btn"
                  onClick={() => setPhase('lobby')}
                >
                  Back to Setup
                </button>
              </div>
            </div>

            {/* Key Metrics Grid */}
            <div className="typing-summary-grid">
              <div className="typing-summary-card accent">
                <span className="typing-stat-label">Speed (WPM)</span>
                <strong style={{ fontSize: 30, color: 'var(--accent-jade)' }}>{summary.wpm}</strong>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {summary.cpm} chars/min
                </span>
              </div>
              <div className="typing-summary-card">
                <span className="typing-stat-label">Accuracy</span>
                <strong style={{ fontSize: 30 }}>{summary.accuracy}%</strong>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {summary.correctKeystrokes} ok · {summary.mistakeKeystrokes} miss
                </span>
              </div>
              <div className="typing-summary-card">
                <span className="typing-stat-label">Typed</span>
                <strong style={{ fontSize: 30 }}>{summary.wordsTyped}</strong>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  words ({summary.charsTyped} Hanzi chars)
                </span>
              </div>
              <div className="typing-summary-card">
                <span className="typing-stat-label">Sentences</span>
                <strong style={{ fontSize: 30 }}>{summary.sentencesCompleted}</strong>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {summary.skippedChars} char{summary.skippedChars === 1 ? '' : 's'} skipped
                </span>
              </div>
            </div>

            {/* Struggle List Changes */}
            <div
              className="stack"
              style={{
                gap: 10,
                padding: '14px 16px',
                borderRadius: 12,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14 }}>Struggle List Updates This Run</div>

              <div className="row-wrap" style={{ gap: 8 }}>
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Added / Reset to 0/5:
                </span>
                {summary.addedToStruggle.length > 0 ? (
                  summary.addedToStruggle.map((w) => (
                    <span key={w} className="tag tag-hard">
                      {w}
                    </span>
                  ))
                ) : (
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>None</span>
                )}
              </div>

              <div className="row-wrap" style={{ gap: 8 }}>
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Mastered & Cleared (5/5 in a row):
                </span>
                {summary.clearedFromStruggle.length > 0 ? (
                  summary.clearedFromStruggle.map((w) => (
                    <span key={w} className="tag tag-known">
                      ✓ {w}
                    </span>
                  ))
                ) : (
                  <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>None yet</span>
                )}
              </div>
            </div>
          </div>

          <TypingLeaderboard
            entries={leaderboard}
            selectedDurationFilter={summary.durationSeconds}
            onClearHistory={() => {
              onClearLeaderboard();
              onNotify('Cleared personal typing leaderboard');
            }}
          />
        </div>
      )}
    </div>
  );
}
