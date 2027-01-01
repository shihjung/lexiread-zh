export type WordStatus = 'known' | 'review' | 'hard';

export type PhoneticScript = 'zhuyin' | 'pinyin' | 'both';

export type ContentType = 'story' | 'dialogue' | 'essay' | 'journal';

/** Approximate target Traditional Chinese character count (or legacy 'short' | 'medium') */
export type StoryLength = number | 'short' | 'medium';

export type AppView =
  | 'reader'
  | 'translator'
  | 'typing'
  | 'flashcards'
  | 'vocabulary'
  | 'grammar';

export type TypingDurationSeconds = 60 | 120 | 180 | 300;

export interface TypingSentence {
  id: string;
  tokens: WordToken[];
  english?: string;
  sourceMode: 'demo' | 'ai';
}

export interface TypingStruggleItem {
  /** Word or character added when skipped during typing */
  word: string;
  zhuyin: string;
  meaning?: string;
  /** Consecutive clean correct completions; removed automatically at 5 */
  streak: number;
  skippedCount: number;
  updatedAt: number;
}

export interface TypingLeaderboardEntry {
  id: string;
  durationSeconds: TypingDurationSeconds;
  wpm: number;
  accuracy: number;
  charsTyped: number;
  wordsTyped: number;
  sentencesCompleted: number;
  skippedCount: number;
  guideMode: 'guide' | 'blind';
  createdAt: number;
}

export interface VocabSource {
  id: string;
  name: string;
  description?: string;
  /** Optional parent group for nested textbook trees (e.g., "Dangdai Textbook") */
  group?: string;
  createdAt: number;
}

export interface VocabList {
  id: string;
  sourceId: string;
  name: string;
  enabled: boolean;
  createdAt: number;
}

export interface VocabEntry {
  id: string;
  sourceId: string;
  listId: string;
  hanzi: string;
  zhuyin: string;
  pinyin: string;
  meaning: string;
  pos?: string;
  notes?: string;
  status: WordStatus;
  createdAt: number;
  updatedAt: number;
}

export interface GrammarTarget {
  id: string;
  sourceId: string;
  listId?: string;
  pattern: string;
  title: string;
  notes: string;
  example: string;
  exampleZhuyin?: string;
  exampleEnglish?: string;
  matchHints: string[];
  enabled: boolean;
}

export interface WordToken {
  text: string;
  zhuyin?: string;
  pinyin?: string;
  meaning?: string;
  pos?: string;
  isPunctuation?: boolean;
}

export interface ReadingParagraph {
  speaker?: string;
  tokens: WordToken[];
}

export interface StoryItem {
  id: string;
  title: string;
  titleZhuyin?: string;
  contentType: ContentType;
  length: StoryLength;
  topic?: string;
  unknownBudget: number;
  paragraphs: ReadingParagraph[];
  englishSummary: string;
  grammarUsed: string[];
  reviewWordsIncluded: string[];
  priorityVocabLabel?: string;
  priorityGrammarLabel?: string;
  priorityWordsIncluded?: string[];
  createdAt: number;
  sourceMode: 'demo' | 'ai';
}

export interface AdaptationNote {
  original: string;
  adapted: string;
  zhuyin: string;
  pinyin?: string;
  reason: string;
}

export interface AdaptedTextItem {
  id: string;
  originalText: string;
  mode: 'full' | 'summary';
  title: string;
  paragraphs: ReadingParagraph[];
  englishSummary: string;
  adaptations: AdaptationNote[];
  grammarUsed: string[];
  priorityVocabLabel?: string;
  priorityGrammarLabel?: string;
  createdAt: number;
  sourceMode: 'demo' | 'ai';
}

export interface AISettings {
  mode: 'demo' | 'openai-compatible' | 'gemini';
  apiKey: string;
  endpoint: string;
  model: string;
  speechRate: number;
  defaultPhonetic: PhoneticScript;
  showRubyByDefault: boolean;
  readingFont: 'sans' | 'serif';
  fontSize: 'sm' | 'md' | 'lg';
  /** Multi-select priority targets: 'source:<sourceId>' | 'list:<listId>' (empty = Balanced) */
  priorityVocabTargets: string[];
  /** Multi-select priority targets: 'source:<sourceId>' | 'list:<listId>' | 'grammar:<grammarId>' (empty = Balanced) */
  priorityGrammarTargets: string[];
}

export interface SourceMembershipBadge {
  sourceId: string;
  sourceName: string;
  listId: string;
  listName: string;
  enabled: boolean;
  label: string;
}

export interface DeduplicatedWord {
  hanzi: string;
  zhuyin: string;
  pinyin: string;
  meaning: string;
  pos?: string;
  notes?: string;
  status: WordStatus;
  entryIds: string[];
  memberships: SourceMembershipBadge[];
  inActivePool: boolean;
  updatedAt: number;
}

export interface EnrichedWordDraft {
  hanzi: string;
  zhuyin: string;
  pinyin: string;
  meaning: string;
  pos?: string;
  notes?: string;
  source: 'provided' | 'ai' | 'demo-dict' | 'needs-edit';
}

export interface EnrichedGrammarDraft {
  pattern: string;
  title: string;
  notes: string;
  example: string;
  exampleZhuyin?: string;
  exampleEnglish?: string;
  matchHints: string[];
}

export interface AppStateData {
  sources: VocabSource[];
  lists: VocabList[];
  entries: VocabEntry[];
  grammar: GrammarTarget[];
  stories: StoryItem[];
  adaptations: AdaptedTextItem[];
  typingStruggleList: TypingStruggleItem[];
  typingLeaderboard: TypingLeaderboardEntry[];
  settings: AISettings;
}

export interface BackupPayload {
  app: 'LexiRead-zh-TW';
  schemaVersion: 1;
  exportedAt: string;
  data: AppStateData;
}
