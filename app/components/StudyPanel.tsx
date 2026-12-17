'use client';

import { Layers, Loader2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DECKS_KEY,
  TOPICS_KEY,
  addDeck,
  addTopicSet,
  deckTitle,
  documentsIn,
  parseDecks,
  parseTopicSets,
  scopeName,
  studyFolders,
  toItems,
  topicsKey,
  type Deck,
  type Difficulty,
  type StudyItem,
  type StudyKind,
  type StudyResponse,
  type TopicSet,
} from '@/lib/study';
import type { Document } from '../types';
import FlashcardSession from './FlashcardSession';
import QuizSession from './QuizSession';
import SlideViewer from './SlideViewer';

interface Props {
  /** Every document, and the IDs ticked in the sidebar. */
  documents: Document[];
  selectedIds: string[];
  chatModel: string;
  loaded: boolean;
}

// Items asked for per request. The backend caps a request at 10; a few short calls keep each
// well inside Vercel's time limit, and the student sees progress between them.
const BATCH = 10;
const MAX_REQUESTS = 6;

const COUNTS = [5, 10, 20];
const SLIDE_COUNTS = [6, 8, 10, 12];

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'recall', label: 'Recall: definitions and frameworks' },
  { value: 'application', label: 'Application: use an idea in a situation' },
  { value: 'case', label: 'Case-style: a decision or problem' },
];

function saveDecks(decks: Deck[]): void {
  try {
    localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Storage can be unavailable (private mode, quota): the deck still works this visit.
  }
}

function saveTopicSets(sets: TopicSet[]): void {
  try {
    localStorage.setItem(TOPICS_KEY, JSON.stringify(sets));
  } catch {
    // Storage can be unavailable (private mode, quota): the topics still work this visit.
  }
}

function newId(): string {
  return `deck_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Flashcards and practice questions, written from the ticked documents and saved in this browser. */
export default function StudyPanel({ documents: allDocuments, selectedIds, chatModel, loaded }: Props) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [active, setActive] = useState<Deck | null>(null);
  // The folder decks are written from, by full path; '' means the documents ticked in the sidebar.
  const [folder, setFolder] = useState('');
  const [kind, setKind] = useState<StudyKind>('flashcards');
  const [count, setCount] = useState(10);
  const [slideCount, setSlideCount] = useState(8);
  const [difficulty, setDifficulty] = useState<Difficulty>('recall');
  const [topic, setTopic] = useState('');
  const [topicSets, setTopicSets] = useState<TopicSet[]>([]);
  const [findingTopics, setFindingTopics] = useState(false);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser, so it can't seed the initial
    // (server-rendered) state; syncing it in once after mount is intended.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDecks(parseDecks(localStorage.getItem(DECKS_KEY)));
      setTopicSets(parseTopicSets(localStorage.getItem(TOPICS_KEY)));
    } catch {
      setDecks([]);
    }
  }, []);

  const generating = progress !== null;
  const folders = studyFolders(allDocuments);
  // A folder that no longer holds documents (moved, deleted) falls back to the ticked ones.
  const scope = folders.includes(folder) ? folder : '';
  const documents = scope
    ? documentsIn(allDocuments, scope)
    : allDocuments.filter((d) => selectedIds.includes(d.id));
  const key = topicsKey(documents.map((d) => d.id));
  const topics = topicSets.find((set) => set.key === key)?.topics ?? [];
  // A topic suggested for other documents isn't offered for these.
  const chosenTopic = topics.includes(topic) ? topic : '';

  const findTopics = async (docs: Document[]) => {
    const docsKey = topicsKey(docs.map((d) => d.id));
    setTopicsError(null);
    setFindingTopics(true);
    try {
      const res = await fetch('/api/backend/study/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_ids: docs.map((d) => d.id), chat_model: chatModel }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || 'Could not find topics.');
      }
      const data: { topics: string[] } = await res.json();
      if (data.topics.length === 0) {
        setTopicsError('No topics found in these documents.');
        return;
      }
      const next = addTopicSet(topicSets, { key: docsKey, topics: data.topics });
      setTopicSets(next);
      saveTopicSets(next);
    } catch (err) {
      setTopicsError(err instanceof Error ? err.message : 'Could not find topics.');
    } finally {
      setFindingTopics(false);
    }
  };

  const chooseClass = (path: string) => {
    setFolder(path);
    setTopic('');
    if (!path) return;
    const docs = documentsIn(allDocuments, path);
    const known = topicSets.some((set) => set.key === topicsKey(docs.map((d) => d.id)));
    if (!known && !findingTopics) void findTopics(docs);
  };

  const generate = async () => {
    setError(null);
    const items: StudyItem[] = [];
    const used: string[] = [];
    let failure: string | null = null;

    if (kind === 'slides') {
      setProgress('Writing slides…');
      try {
        const res = await fetch('/api/backend/study/slides', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            document_ids: documents.map((d) => d.id),
            topic: chosenTopic,
            slides: slideCount,
            subject: scopeName(scope, documents.map((d) => d.filename)),
            chat_model: chatModel,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.detail || 'Could not write slides.');
        }
        const data: StudyResponse = await res.json();
        items.push(...toItems('slides', data.items));
      } catch (err) {
        failure = err instanceof Error ? err.message : 'Could not write slides.';
      }
    } else {
      for (let request = 0; request < MAX_REQUESTS && items.length < count; request++) {
        setProgress(`Writing ${kind}… ${items.length} of ${count}`);
        try {
          const res = await fetch('/api/backend/study/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              document_ids: documents.map((d) => d.id),
              kind,
              count: Math.min(BATCH, count - items.length),
              difficulty,
              topic: chosenTopic,
              exclude: used,
              chat_model: chatModel,
            }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.detail || 'Could not write study material.');
          }
          const data: StudyResponse = await res.json();
          items.push(...toItems(kind, data.items));
          used.push(...data.passage_ids);
          if (data.exhausted) break;
        } catch (err) {
          failure = err instanceof Error ? err.message : 'Could not write study material.';
          break;
        }
      }
    }
    setProgress(null);

    const kept = items.slice(0, kind === 'slides' ? slideCount : count);
    if (kept.length === 0) {
      setError(
        failure ??
          'Nothing could be written from these documents. Try other documents, or a different topic.',
      );
      return;
    }
    if (failure) setError(`${failure} Kept the ${kept.length} written so far.`);

    const deck: Deck = {
      id: newId(),
      kind,
      title: deckTitle(
        kind,
        chosenTopic,
        scopeName(scope, documents.map((d) => d.filename)),
        new Date(),
      ),
      createdAt: new Date().toISOString(),
      items: kept,
      folder: scope,
    };
    const next = addDeck(decks, deck);
    setDecks(next);
    saveDecks(next);
    setActive(deck);
  };

  const removeDeck = (deck: Deck) => {
    if (!confirm(`Delete "${deck.title}"? You can write a new one from your documents any time.`)) return;
    const next = decks.filter((d) => d.id !== deck.id);
    setDecks(next);
    saveDecks(next);
  };

  if (active) {
    const Session = { flashcards: FlashcardSession, questions: QuizSession, slides: SlideViewer }[active.kind];
    return (
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <Session deck={active} onExit={() => setActive(null)} />
      </div>
    );
  }

  const noDocuments = loaded && documents.length === 0;
  // Saved decks under the folder they came from, folders in the order of their newest deck.
  const deckGroups = decks.reduce<{ folder: string; decks: Deck[] }[]>((groups, deck) => {
    const group = groups.find((g) => g.folder === deck.folder);
    if (group) group.decks.push(deck);
    else groups.push({ folder: deck.folder, decks: [deck] });
    return groups;
  }, []);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-8">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800 mb-1">Make something to study</h2>
          <p className="text-sm text-slate-500 mb-4">
            Pick a class, then a topic if you want one. Everything names the document and the
            sentence it comes from. This uses your AI key&apos;s credit.
          </p>

          <div className="grid grid-cols-3 gap-2 mb-4">
            {(
              [
                ['flashcards', 'Flashcards'],
                ['questions', 'Practice questions'],
                ['slides', 'Summary slides'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setKind(value)}
                aria-pressed={kind === value}
                className={`px-3 py-2 rounded-lg border text-sm ${
                  kind === value
                    ? 'border-columbia-500 bg-columbia-50 text-columbia-700'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <label className="block text-sm text-slate-600">
              Class (folder)
              <select
                value={scope}
                onChange={(e) => chooseClass(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">
                  Documents ticked in the sidebar ({allDocuments.filter((d) => selectedIds.includes(d.id)).length})
                </option>
                {folders.map((path) => (
                  <option key={path} value={path}>
                    {path} ({documentsIn(allDocuments, path).length})
                  </option>
                ))}
              </select>
            </label>
            {scope && (
              <p className="text-xs text-slate-500 break-words">
                Folder: {scope}. Every document in it is used, ticked or not.
              </p>
            )}

            <label className="block text-sm text-slate-600">
              {kind === 'slides' ? 'How many slides' : 'How many'}
              <select
                value={kind === 'slides' ? slideCount : count}
                onChange={(e) =>
                  kind === 'slides' ? setSlideCount(Number(e.target.value)) : setCount(Number(e.target.value))
                }
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {(kind === 'slides' ? SLIDE_COUNTS : COUNTS).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            {kind === 'questions' && (
              <label className="block text-sm text-slate-600">
                Style
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="text-sm text-slate-600">
              <label htmlFor="study-topic">Topic (optional)</label>
              <select
                id="study-topic"
                value={chosenTopic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={topics.length === 0}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">
                  {topics.length === 0
                    ? 'Find topics first, or cover the whole documents'
                    : 'Whole documents (no topic)'}
                </option>
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                onClick={() => void findTopics(documents)}
                disabled={findingTopics || generating || !loaded || documents.length === 0}
                className="mt-1 text-xs text-columbia-600 hover:underline disabled:opacity-50 disabled:no-underline"
              >
                {findingTopics
                  ? 'Reading your documents…'
                  : topics.length === 0
                    ? 'Find topics in these documents'
                    : 'Find topics again'}
              </button>
              {topicsError && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {topicsError}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={generate}
            disabled={generating || !loaded || documents.length === 0}
            className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 bg-columbia-600 text-white rounded-xl hover:bg-columbia-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {generating && <Loader2 className="w-4 h-4 animate-spin" />}
            {progress ?? 'Generate'}
          </button>
          {noDocuments && (
            <p className="mt-2 text-sm text-amber-800">
              Tick at least one document in the sidebar, or choose a folder.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-800 mb-3">My decks</h2>
          {decks.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nothing saved yet. Decks are kept in this browser only.
            </p>
          ) : (
            <div className="space-y-5">
              {deckGroups.map((group) => (
                <div key={group.folder}>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2 break-words">
                    {group.folder || 'Ticked documents'}
                  </h3>
                  <ul className="space-y-2">
                    {group.decks.map((deck) => (
                      <li
                        key={deck.id}
                        className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3"
                      >
                        <Layers className="w-4 h-4 text-columbia-500 flex-shrink-0" />
                        <button onClick={() => setActive(deck)} className="flex-1 text-left min-w-0">
                          <span className="block text-sm font-medium text-slate-800 break-words">
                            {deck.title}
                          </span>
                          <span className="block text-xs text-slate-500">{deck.items.length} {{ flashcards: 'cards', questions: 'questions', slides: 'slides' }[deck.kind]}</span>
                        </button>
                        <button
                          onClick={() => removeDeck(deck)}
                          title="Delete deck"
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
