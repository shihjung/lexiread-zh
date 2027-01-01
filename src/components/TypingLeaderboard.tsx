import { useMemo, useState } from 'react';
import { Award, Trash2, Trophy } from 'lucide-react';
import type { TypingDurationSeconds, TypingLeaderboardEntry } from '../types';

interface TypingLeaderboardProps {
  entries: TypingLeaderboardEntry[];
  selectedDurationFilter?: TypingDurationSeconds | 'all';
  onClearHistory: () => void;
}

const DURATION_FILTERS: { value: TypingDurationSeconds | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 60, label: '1 min' },
  { value: 120, label: '2 min' },
  { value: 180, label: '3 min' },
  { value: 300, label: '5 min' },
];

function formatDurationBadge(seconds: TypingDurationSeconds): string {
  return `${Math.round(seconds / 60)} min`;
}

function formatRunDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export function TypingLeaderboard({
  entries,
  selectedDurationFilter = 'all',
  onClearHistory,
}: TypingLeaderboardProps) {
  const [filter, setFilter] = useState<TypingDurationSeconds | 'all'>(selectedDurationFilter);
  const [confirmClear, setConfirmClear] = useState(false);

  const ranked = useMemo(() => {
    const filtered =
      filter === 'all' ? entries : entries.filter((e) => e.durationSeconds === filter);
    return [...filtered].sort((a, b) => {
      if (b.wpm !== a.wpm) return b.wpm - a.wpm;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return b.createdAt - a.createdAt;
    });
  }, [entries, filter]);

  const bestByDuration = useMemo(() => {
    const map = new Map<TypingDurationSeconds, number>();
    for (const e of entries) {
      const prev = map.get(e.durationSeconds) ?? 0;
      if (e.wpm > prev) map.set(e.durationSeconds, e.wpm);
    }
    return map;
  }, [entries]);

  return (
    <div className="card card-padded stack" style={{ gap: 14 }}>
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <Trophy size={18} style={{ color: 'var(--accent-jade)' }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15.5 }}>Personal Leaderboard</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Saved locally on this device · ranked by Words Per Minute (WPM)
            </div>
          </div>
        </div>

        {entries.length > 0 &&
          (!confirmClear ? (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={14} />
              Clear
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-hard"
              onClick={() => {
                onClearHistory();
                setConfirmClear(false);
              }}
            >
              Confirm Clear All?
            </button>
          ))}
      </div>

      {/* Best WPM Summary Strip by Duration */}
      {entries.length > 0 && (
        <div className="row-wrap" style={{ gap: 6 }}>
          {([60, 120, 180, 300] as TypingDurationSeconds[]).map((dur) => {
            const best = bestByDuration.get(dur);
            return (
              <span
                key={dur}
                className={`tag ${best ? 'tag-known' : ''}`}
                style={{ fontSize: 12 }}
              >
                {formatDurationBadge(dur)} best: {best !== undefined ? `${best} WPM` : '—'}
              </span>
            );
          })}
        </div>
      )}

      {/* Duration Filter Tabs */}
      <div className="segmented" style={{ width: 'fit-content', maxWidth: '100%', overflowX: 'auto' }}>
        {DURATION_FILTERS.map((opt) => (
          <button
            key={String(opt.value)}
            type="button"
            id={`typing-lb-filter-${opt.value}`}
            className={`segmented-btn ${filter === opt.value ? 'active' : ''}`}
            onClick={() => setFilter(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {ranked.length === 0 ? (
        <div
          style={{
            padding: '24px 16px',
            borderRadius: 12,
            background: 'var(--bg-elevated)',
            border: '1px dashed var(--border-strong)',
            textAlign: 'center',
            fontSize: 13.5,
            color: 'var(--ink-muted)',
          }}
        >
          No completed runs recorded for this duration yet. Finish a timed session to set your personal best!
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="typing-lb-table">
            <thead>
              <tr>
                <th>#</th>
                <th>WPM</th>
                <th>Accuracy</th>
                <th>Typed</th>
                <th>Duration</th>
                <th>Mode</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {ranked.slice(0, 20).map((entry, idx) => (
                <tr key={entry.id}>
                  <td>
                    {idx === 0 ? (
                      <span className="row" style={{ gap: 4, color: 'var(--accent-jade)', fontWeight: 700 }}>
                        <Award size={14} /> 1
                      </span>
                    ) : (
                      idx + 1
                    )}
                  </td>
                  <td style={{ fontWeight: 700, color: 'var(--accent-jade)', fontSize: 15 }}>
                    {entry.wpm}
                  </td>
                  <td>{entry.accuracy}%</td>
                  <td>
                    {entry.wordsTyped} words{' '}
                    <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
                      ({entry.charsTyped} chars)
                    </span>
                  </td>
                  <td>
                    <span className="tag">{formatDurationBadge(entry.durationSeconds)}</span>
                  </td>
                  <td>
                    <span className={`tag ${entry.guideMode === 'blind' ? 'tag-review' : ''}`}>
                      {entry.guideMode === 'blind' ? 'Hanzi Only' : 'Guide'}
                    </span>
                  </td>
                  <td style={{ color: 'var(--ink-muted)', fontSize: 12.5, whiteSpace: 'nowrap' }}>
                    {formatRunDate(entry.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
