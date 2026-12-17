/**
 * Flashcards and practice questions: the saved decks and a study session's bookkeeping.
 * Free of React and Next.js imports so `node --test` runs it directly.
 */

/** localStorage key holding this browser's saved decks. */
export const DECKS_KEY = 'mba-copilot:study-decks';

/** Decks kept in a browser: saving another drops the oldest. */
export const MAX_DECKS = 20;

/** Slides are stored as items too: `prompt` is the slide's title and `answer` its bullets, one per line. */
export type StudyKind = 'flashcards' | 'questions' | 'slides';

export const KIND_LABELS: Record<StudyKind, string> = {
  flashcards: 'Flashcards',
  questions: 'Questions',
  slides: 'Slides',
};

/** A slide's bullets. */
export const bulletsOf = (item: StudyItem): string[] =>
  item.answer.split('\n').map((line) => line.trim()).filter(Boolean);
export type Difficulty = 'recall' | 'application' | 'case';

/** One flashcard (front and back) or one open-ended question (question and model answer). */
export interface StudyItem {
  prompt: string;
  answer: string;
  /** The sentence from the document that backs the answer. */
  quote: string;
  filename: string;
  passageId: string;
}

export interface Deck {
  id: string;
  kind: StudyKind;
  title: string;
  createdAt: string;
  items: StudyItem[];
  /** The folder it was written from, as its full path; '' when it came from ticked documents. */
  folder: string;
}

/** A batch from POST /study/generate: cards use front/back, questions use question/answer. */
export interface StudyResponse {
  items: Record<string, unknown>[];
  passage_ids: string[];
  exhausted?: boolean;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The items of an API batch in one shape; anything missing a field is left out. */
export function toItems(kind: StudyKind, raw: readonly Record<string, unknown>[]): StudyItem[] {
  const [promptKey, answerKey] = {
    flashcards: ['front', 'back'],
    questions: ['question', 'answer'],
    slides: ['title', 'answer'],
  }[kind];
  const items: StudyItem[] = [];
  for (const entry of raw) {
    const item = {
      prompt: text(entry[promptKey]),
      answer: text(entry[answerKey]),
      quote: text(entry.quote),
      filename: text(entry.filename),
      passageId: text(entry.passage_id),
    };
    if (item.prompt && item.answer) items.push(item);
  }
  return items;
}

/** Saved decks read back from storage; anything malformed is ignored. */
export function parseDecks(raw: string | null): Deck[] {
  let saved: unknown;
  try {
    saved = raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  const decks: Deck[] = [];
  for (const entry of saved) {
    if (!entry || typeof entry !== 'object') continue;
    const { id, kind, title, createdAt, items, folder } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || !id) continue;
    if (kind !== 'flashcards' && kind !== 'questions' && kind !== 'slides') continue;
    if (typeof title !== 'string' || typeof createdAt !== 'string' || !Array.isArray(items)) continue;
    const kept: StudyItem[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const { prompt, answer, quote, filename, passageId } = item as Record<string, unknown>;
      if (typeof prompt !== 'string' || !prompt || typeof answer !== 'string' || !answer) continue;
      kept.push({
        prompt,
        answer,
        quote: typeof quote === 'string' ? quote : '',
        filename: typeof filename === 'string' ? filename : '',
        passageId: typeof passageId === 'string' ? passageId : '',
      });
    }
    if (kept.length > 0) {
      decks.push({ id, kind, title, createdAt, items: kept, folder: typeof folder === 'string' ? folder : '' });
    }
  }
  return decks.slice(0, MAX_DECKS);
}

/** The decks with this one first, and only the newest MAX_DECKS kept. */
export function addDeck(decks: readonly Deck[], deck: Deck): Deck[] {
  return [deck, ...decks.filter((d) => d.id !== deck.id)].slice(0, MAX_DECKS);
}

/** The documents of a folder: those in it and in the folders inside it. */
export function documentsIn<T extends { filename: string }>(docs: readonly T[], folder: string): T[] {
  return docs.filter((doc) => doc.filename.startsWith(`${folder}/`));
}

/** Every folder that holds documents (directly or in a folder inside it), by full path. */
export function studyFolders(docs: readonly { filename: string }[]): string[] {
  const folders = new Set<string>();
  for (const { filename } of docs) {
    // "A/B/file.pdf" puts a document in "A/B" and in "A".
    for (let end = filename.lastIndexOf('/'); end > 0; end = filename.lastIndexOf('/', end - 1)) {
      folders.add(filename.slice(0, end));
    }
  }
  return [...folders].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

/** What a deck was written from, in words: the folder, one document, or a count of documents. */
export function scopeName(folder: string, documentNames: readonly string[]): string {
  if (folder) return folder;
  return documentNames.length === 1 ? documentNames[0] : `${documentNames.length} documents`;
}

/** A deck's title: what it covers (and the topic, if any) and when it was made. */
export function deckTitle(kind: StudyKind, topic: string, scope: string, when: Date): string {
  const what = topic.trim() ? `${scope} · ${topic.trim()}` : scope;
  const date = when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${KIND_LABELS[kind]}: ${what} (${date})`;
}

/** Where a study session stands. `queue` holds the item numbers still to do, first one next. */
export interface Session {
  queue: number[];
  /** Items the student rated "Got it" at least once. */
  got: number[];
  /** Items the student ever rated "Again" or "Missed", even if they later got them. */
  missed: number[];
}

/** A session over these item numbers, in this order. */
export function startSession(order: readonly number[]): Session {
  return { queue: [...order], got: [], missed: [] };
}

/** `count` item numbers in a random order. */
export function shuffled(count: number, random: () => number = Math.random): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** How far into the queue a card rated "Again" comes back: soon, but not straight away. */
export const AGAIN_GAP = 3;

/**
 * Rate the item at the front of the queue. A good rating removes it. A poor one records it as
 * missed and, when `repeat` is set (flashcards), brings it back a few cards later.
 */
export function rate(session: Session, good: boolean, repeat: boolean): Session {
  const [current, ...rest] = session.queue;
  if (current === undefined) return session;
  if (good) {
    return {
      ...session,
      queue: rest,
      got: session.got.includes(current) ? session.got : [...session.got, current],
    };
  }
  const missed = session.missed.includes(current) ? session.missed : [...session.missed, current];
  if (!repeat) return { ...session, queue: rest, missed };
  const at = Math.min(AGAIN_GAP, rest.length);
  return { ...session, queue: [...rest.slice(0, at), current, ...rest.slice(at)], missed };
}

export function isDone(session: Session): boolean {
  return session.queue.length === 0;
}

/** Items first rated well, out of `total`. */
export function firstTimeRight(session: Session, total: number): number {
  return total - session.missed.length;
}

/** localStorage key holding topic suggestions, by the documents they were made from. */
export const TOPICS_KEY = 'mba-copilot:study-topics';

/** Suggestions kept in a browser: saving another drops the oldest. */
export const MAX_TOPIC_SETS = 20;

export interface TopicSet {
  /** The documents' IDs, sorted and joined: the same ticks give the same key. */
  key: string;
  topics: string[];
}

export function topicsKey(documentIds: readonly string[]): string {
  return [...documentIds].sort().join('|');
}

/** Saved topic suggestions read back from storage; anything malformed is ignored. */
export function parseTopicSets(raw: string | null): TopicSet[] {
  let saved: unknown;
  try {
    saved = raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  const sets: TopicSet[] = [];
  for (const entry of saved) {
    if (!entry || typeof entry !== 'object') continue;
    const { key, topics } = entry as Record<string, unknown>;
    if (typeof key !== 'string' || !key || !Array.isArray(topics)) continue;
    const names = topics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
    if (names.length > 0) sets.push({ key, topics: names });
  }
  return sets.slice(0, MAX_TOPIC_SETS);
}

/** The sets with this one first, replacing any for the same documents, and only the newest kept. */
export function addTopicSet(sets: readonly TopicSet[], set: TopicSet): TopicSet[] {
  return [set, ...sets.filter((s) => s.key !== set.key)].slice(0, MAX_TOPIC_SETS);
}

export type SlideLayout = 'cover' | 'body' | 'takeaways';

/** Which layout a slide gets: the first is the cover, the last the takeaways, the rest are body slides. */
export function slideLayout(index: number, total: number): SlideLayout {
  if (total < 3) return 'body';
  if (index === 0) return 'cover';
  if (index === total - 1) return 'takeaways';
  return 'body';
}
