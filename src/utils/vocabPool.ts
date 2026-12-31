import type {
  DeduplicatedWord,
  GrammarTarget,
  ReadingParagraph,
  SourceMembershipBadge,
  VocabEntry,
  VocabList,
  VocabSource,
  WordStatus,
} from '../types';

const STATUS_PRIORITY: Record<WordStatus, number> = {
  hard: 3,
  review: 2,
  known: 1,
};

export interface VocabPoolIndex {
  /** Deduplicated map by Traditional Hanzi across ALL sources/lists */
  byHanzi: Map<string, DeduplicatedWord>;
  /** Deduplicated Traditional Hanzi present in ANY currently enabled list */
  activePoolSet: Set<string>;
  /** Deduplicated entries in active pool whose status is known */
  activeKnownWords: DeduplicatedWord[];
  /** Deduplicated entries in review or hard queue (across all lists) */
  reviewQueue: DeduplicatedWord[];
  /** Hard words only */
  hardWords: DeduplicatedWord[];
  /** Review-only words */
  reviewOnlyWords: DeduplicatedWord[];
  /** Total raw entries inside enabled lists before deduplication */
  activeRawEntryCount: number;
  /** Count of overlapping duplicates automatically merged in the active pool */
  overlapCount: number;
}

export function buildVocabIndex(
  sources: VocabSource[],
  lists: VocabList[],
  entries: VocabEntry[]
): VocabPoolIndex {
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const listMap = new Map(lists.map((l) => [l.id, l]));
  const byHanzi = new Map<string, DeduplicatedWord>();

  let activeRawEntryCount = 0;

  for (const entry of entries) {
    const hanzi = entry.hanzi.trim();
    if (!hanzi) continue;

    const list = listMap.get(entry.listId);
    const source = sourceMap.get(entry.sourceId);
    const isEnabled = Boolean(list?.enabled);
    if (isEnabled) {
      activeRawEntryCount += 1;
    }

    const rawSourceName = source?.name ?? 'Uncategorized';
    const sourceName = source?.group
      ? `${source.group.replace(/\s*Textbook$/i, '')} ${rawSourceName}`
      : rawSourceName;
    const listName = list?.name ?? 'Default List';
    const shortListLabel = `${sourceName} · ${listName}`;

    const badge: SourceMembershipBadge = {
      sourceId: entry.sourceId,
      sourceName,
      listId: entry.listId,
      listName,
      enabled: isEnabled,
      label: shortListLabel,
    };

    const existing = byHanzi.get(hanzi);
    if (!existing) {
      byHanzi.set(hanzi, {
        hanzi,
        zhuyin: entry.zhuyin,
        pinyin: entry.pinyin,
        meaning: entry.meaning,
        pos: entry.pos,
        notes: entry.notes,
        status: entry.status,
        entryIds: [entry.id],
        memberships: [badge],
        inActivePool: isEnabled,
        updatedAt: entry.updatedAt,
      });
    } else {
      existing.entryIds.push(entry.id);
      if (!existing.memberships.some((m) => m.listId === badge.listId)) {
        existing.memberships.push(badge);
      }
      if (isEnabled) {
        existing.inActivePool = true;
      }
      // Prefer richer fields if missing
      if (!existing.zhuyin && entry.zhuyin) existing.zhuyin = entry.zhuyin;
      if (!existing.pinyin && entry.pinyin) existing.pinyin = entry.pinyin;
      if (!existing.meaning && entry.meaning) existing.meaning = entry.meaning;
      if (!existing.pos && entry.pos) existing.pos = entry.pos;
      if (!existing.notes && entry.notes) existing.notes = entry.notes;
      // Highest urgency status wins across overlapping entries
      if (STATUS_PRIORITY[entry.status] > STATUS_PRIORITY[existing.status]) {
        existing.status = entry.status;
      }
      if (entry.updatedAt > existing.updatedAt) {
        existing.updatedAt = entry.updatedAt;
      }
    }
  }

  const activePoolSet = new Set<string>();
  const activeKnownWords: DeduplicatedWord[] = [];
  const reviewQueue: DeduplicatedWord[] = [];
  const hardWords: DeduplicatedWord[] = [];
  const reviewOnlyWords: DeduplicatedWord[] = [];

  for (const word of byHanzi.values()) {
    if (word.inActivePool) {
      activePoolSet.add(word.hanzi);
      activeKnownWords.push(word);
    }
    if (word.status === 'hard') {
      hardWords.push(word);
      reviewQueue.push(word);
    } else if (word.status === 'review') {
      reviewOnlyWords.push(word);
      reviewQueue.push(word);
    }
  }

  // Sort review queue: Hard first, then most recently updated
  reviewQueue.sort((a, b) => {
    const diff = STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status];
    if (diff !== 0) return diff;
    return b.updatedAt - a.updatedAt;
  });

  const overlapCount = Math.max(0, activeRawEntryCount - activePoolSet.size);

  return {
    byHanzi,
    activePoolSet,
    activeKnownWords,
    reviewQueue,
    hardWords,
    reviewOnlyWords,
    activeRawEntryCount,
    overlapCount,
  };
}

export interface ReadingCoverageStats {
  totalWords: number;
  knownCount: number;
  reviewCount: number;
  hardCount: number;
  unknownCount: number;
  knownPercent: number;
  uniqueUnknownWords: string[];
  matchedGrammar: GrammarTarget[];
}

const FUNCTION_STOPWORDS = new Set([
  '我',
  '你',
  '他',
  '她',
  '它',
  '我們',
  '你們',
  '他們',
  '的',
  '了',
  '是',
  '在',
  '有',
  '和',
  '與',
  '也',
  '都',
  '很',
  '不',
  '這',
  '那',
  '個',
  '一',
  '二',
  '三',
  '人',
  '來',
  '去',
  '上',
  '下',
  '裡',
  '中',
  '到',
  '就',
  '會',
  '要',
  '可以',
  '讓',
  '把',
  '比',
  '被',
  '著',
  '過',
  '嗎',
  '呢',
  '吧',
  '啊',
]);

export function isChineseWordToken(text: string, isPunctuation?: boolean): boolean {
  if (isPunctuation) return false;
  return /[\u4e00-\u9fff]/.test(text);
}

export function getTokenLearningState(
  hanzi: string,
  index: VocabPoolIndex
): 'known' | 'review' | 'hard' | 'unknown' {
  const entry = index.byHanzi.get(hanzi);
  if (entry) {
    if (entry.status === 'hard') return 'hard';
    if (entry.status === 'review') return 'review';
    if (entry.inActivePool) return 'known';
  }
  return 'unknown';
}

export function computeReadingCoverage(
  paragraphs: ReadingParagraph[],
  index: VocabPoolIndex,
  activeGrammar: GrammarTarget[]
): ReadingCoverageStats {
  let totalWords = 0;
  let knownCount = 0;
  let reviewCount = 0;
  let hardCount = 0;
  let unknownCount = 0;
  const uniqueUnknownSet = new Set<string>();
  const fullTextParts: string[] = [];

  for (const para of paragraphs) {
    for (const token of para.tokens) {
      fullTextParts.push(token.text);
      if (!isChineseWordToken(token.text, token.isPunctuation)) continue;

      totalWords += 1;
      const state = getTokenLearningState(token.text, index);
      if (state === 'hard') {
        hardCount += 1;
      } else if (state === 'review') {
        reviewCount += 1;
      } else if (state === 'known' || FUNCTION_STOPWORDS.has(token.text)) {
        knownCount += 1;
      } else {
        unknownCount += 1;
        uniqueUnknownSet.add(token.text);
      }
    }
  }

  const fullText = fullTextParts.join('');
  const matchedGrammar = activeGrammar.filter((g) => {
    if (!g.enabled) return false;
    if (g.matchHints.length === 0) return false;
    return g.matchHints.every((hint) => fullText.includes(hint));
  });

  const knownPercent =
    totalWords > 0
      ? Math.round(((knownCount + reviewCount + hardCount) / totalWords) * 100)
      : 100;

  return {
    totalWords,
    knownCount,
    reviewCount,
    hardCount,
    unknownCount,
    knownPercent,
    uniqueUnknownWords: Array.from(uniqueUnknownSet),
    matchedGrammar,
  };
}

export function parseBulkImportText(
  rawText: string
): { hanzi: string; zhuyin: string; pinyin: string; meaning: string; pos?: string; notes?: string }[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Try JSON array first
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr: Record<string, unknown>[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.entries)
          ? parsed.entries
          : [parsed];
      return arr
        .filter((item) => item && typeof item.hanzi === 'string' && item.hanzi.trim())
        .map((item) => ({
          hanzi: String(item.hanzi).trim(),
          zhuyin: String(item.zhuyin ?? '').trim(),
          pinyin: String(item.pinyin ?? '').trim(),
          meaning: String(item.meaning ?? item.english ?? '').trim(),
          pos: item.pos ? String(item.pos).trim() : undefined,
          notes: item.notes ? String(item.notes).trim() : undefined,
        }));
    } catch {
      // fall through to line parser
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: {
    hanzi: string;
    zhuyin: string;
    pinyin: string;
    meaning: string;
    pos?: string;
    notes?: string;
  }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && /^(hanzi|word|詞彙|詞|繁體|traditional)/i.test(line)) {
      continue;
    }

    // Structured pipe / tab / CSV row with metadata
    if (line.includes('|') || line.includes('\t')) {
      const delimiter = line.includes('|') ? '|' : '\t';
      const parts = line.split(delimiter).map((p) => p.trim().replace(/^"|"$/g, ''));
      const hanzi = parts[0];
      if (!hanzi) continue;
      results.push({
        hanzi,
        zhuyin: parts[1] ?? '',
        pinyin: parts[2] ?? '',
        meaning: parts[3] ?? '',
        pos: parts[4] || undefined,
        notes: parts[5] || undefined,
      });
      continue;
    }

    // Check if comma-separated line is a plain list of Chinese words (e.g. "悠遊卡, 鳳梨酥, 高鐵")
    // vs. CSV metadata row ("悠遊卡, ㄧㄡ ㄧㄡˊ ㄎㄚˇ, Yōuyóukǎ, EasyCard")
    if (line.includes(',') || line.includes('、') || line.includes('，') || line.includes(';')) {
      const parts = line
        .split(/[,，、;；]/)
        .map((p) => p.trim().replace(/^"|"$/g, ''))
        .filter(Boolean);

      const secondPartLooksLikeMetadata =
        parts.length >= 2 &&
        (/[\u3100-\u312f]/.test(parts[1]) || /^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ\s'-]+$/.test(parts[1]));

      if (secondPartLooksLikeMetadata) {
        results.push({
          hanzi: parts[0],
          zhuyin: parts[1] ?? '',
          pinyin: parts[2] ?? '',
          meaning: parts[3] ?? '',
          pos: parts[4] || undefined,
          notes: parts[5] || undefined,
        });
      } else {
        for (const word of parts) {
          const clean = word.replace(/^[\d.)\-•\s]+/, '').trim();
          if (clean) {
            results.push({ hanzi: clean, zhuyin: '', pinyin: '', meaning: '' });
          }
        }
      }
      continue;
    }

    // Plain single word per line (strip optional numbering like "1. 悠遊卡")
    const cleanWord = line.replace(/^[\d.)\-•\s]+/, '').trim();
    if (cleanWord) {
      results.push({ hanzi: cleanWord, zhuyin: '', pinyin: '', meaning: '' });
    }
  }

  // Deduplicate within the same pasted batch
  const seen = new Set<string>();
  return results.filter((item) => {
    if (seen.has(item.hanzi)) return false;
    seen.add(item.hanzi);
    return true;
  });
}

export function formatSourceDisplayName(source: VocabSource | undefined): string {
  if (!source) return 'Uncategorized';
  return source.group ? `${source.group} · ${source.name}` : source.name;
}

export function resolvePriorityVocab(
  targets: string[],
  vocabIndex: VocabPoolIndex,
  sources: VocabSource[],
  lists: VocabList[]
): { label?: string; labels: string[]; words: DeduplicatedWord[] } {
  const cleanTargets = (targets ?? []).filter((t) => t && t !== 'all');
  if (cleanTargets.length === 0) {
    return { label: undefined, labels: [], words: [] };
  }

  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const listMap = new Map(lists.map((l) => [l.id, l]));

  const matchedSourceIds = new Set<string>();
  const matchedListIds = new Set<string>();
  const labels: string[] = [];

  for (const target of cleanTargets) {
    if (target.startsWith('source:')) {
      const sourceId = target.slice('source:'.length);
      matchedSourceIds.add(sourceId);
      const src = sourceMap.get(sourceId);
      if (src) labels.push(formatSourceDisplayName(src));
    } else if (target.startsWith('list:')) {
      const listId = target.slice('list:'.length);
      matchedListIds.add(listId);
      const list = listMap.get(listId);
      if (list) {
        const src = sourceMap.get(list.sourceId);
        labels.push(`${src ? `${src.name} · ` : ''}${list.name}`);
      }
    }
  }

  const words = vocabIndex.activeKnownWords.filter((w) =>
    w.memberships.some(
      (m) => m.enabled && (matchedSourceIds.has(m.sourceId) || matchedListIds.has(m.listId))
    )
  );

  const label =
    labels.length === 0
      ? undefined
      : labels.length <= 2
        ? labels.join(' + ')
        : `${labels.slice(0, 2).join(' + ')} (+${labels.length - 2} more)`;

  return { label, labels, words };
}

export function resolvePriorityGrammar(
  targets: string[],
  grammar: GrammarTarget[],
  sources: VocabSource[],
  lists: VocabList[]
): { label?: string; labels: string[]; targets: GrammarTarget[] } {
  const cleanTargets = (targets ?? []).filter((t) => t && t !== 'all');
  if (cleanTargets.length === 0) {
    return { label: undefined, labels: [], targets: [] };
  }

  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const listMap = new Map(lists.map((l) => [l.id, l]));
  const grammarMap = new Map(grammar.map((g) => [g.id, g]));

  const matchedSourceIds = new Set<string>();
  const matchedListIds = new Set<string>();
  const matchedGrammarIds = new Set<string>();
  const labels: string[] = [];

  for (const target of cleanTargets) {
    if (target.startsWith('source:')) {
      const sourceId = target.slice('source:'.length);
      matchedSourceIds.add(sourceId);
      const src = sourceMap.get(sourceId);
      if (src) labels.push(formatSourceDisplayName(src));
    } else if (target.startsWith('list:')) {
      const listId = target.slice('list:'.length);
      matchedListIds.add(listId);
      const list = listMap.get(listId);
      if (list) {
        const src = sourceMap.get(list.sourceId);
        labels.push(`${src ? `${src.name} · ` : ''}${list.name}`);
      }
    } else if (target.startsWith('grammar:')) {
      const grammarId = target.slice('grammar:'.length);
      matchedGrammarIds.add(grammarId);
      const gr = grammarMap.get(grammarId);
      if (gr) labels.push(gr.pattern);
    }
  }

  const matched = grammar.filter(
    (g) =>
      matchedGrammarIds.has(g.id) ||
      (g.enabled &&
        (matchedSourceIds.has(g.sourceId) || (g.listId ? matchedListIds.has(g.listId) : false)))
  );

  const label =
    labels.length === 0
      ? undefined
      : labels.length <= 2
        ? labels.join(' + ')
        : `${labels.slice(0, 2).join(' + ')} (+${labels.length - 2} more)`;

  return { label, labels, targets: matched };
}
