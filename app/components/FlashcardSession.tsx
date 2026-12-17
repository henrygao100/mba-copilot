'use client';

import { useState } from 'react';
import {
  firstTimeRight,
  isDone,
  rate,
  shuffled,
  startSession,
  type Deck,
  type Session,
} from '@/lib/study';

interface Props {
  deck: Deck;
  onExit: () => void;
}

/** Flip through a deck's cards; cards rated "Again" come back a few cards later. */
export default function FlashcardSession({ deck, onExit }: Props) {
  const [session, setSession] = useState<Session>(() => startSession(shuffled(deck.items.length)));
  const [total, setTotal] = useState(deck.items.length);
  const [flipped, setFlipped] = useState(false);

  const restart = (order: number[]) => {
    setSession(startSession(order));
    setTotal(order.length);
    setFlipped(false);
  };

  const answer = (good: boolean) => {
    setSession((s) => rate(s, good, true));
    setFlipped(false);
  };

  if (isDone(session)) {
    const right = firstTimeRight(session, total);
    return (
      <div className="max-w-xl mx-auto text-center py-12">
        <h2 className="text-2xl font-semibold text-slate-800 mb-2">Deck finished</h2>
        <p className="text-slate-600 mb-6">
          You knew {right} of {total} the first time.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {session.missed.length > 0 && (
            <button
              onClick={() => restart(shuffled(session.missed.length).map((i) => session.missed[i]))}
              className="px-4 py-2 bg-columbia-600 text-white rounded-lg hover:bg-columbia-700"
            >
              Study the {session.missed.length} I missed
            </button>
          )}
          <button
            onClick={() => restart(shuffled(deck.items.length))}
            className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100"
          >
            Study the whole deck again
          </button>
          <button onClick={onExit} className="px-4 py-2 text-slate-600 hover:underline">
            Back to my decks
          </button>
        </div>
      </div>
    );
  }

  const card = deck.items[session.queue[0]];
  const done = total - session.queue.length;

  return (
    <div className="max-w-xl mx-auto py-6">
      <div className="flex items-center justify-between text-sm text-slate-500 mb-3">
        <button onClick={onExit} className="hover:underline">
          ← Back to my decks
        </button>
        <span>
          {session.queue.length} left · {Math.max(0, done)} done
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 min-h-[220px] flex flex-col">
        <p className="text-xs uppercase tracking-wide text-slate-400 mb-2">
          {flipped ? 'Back' : 'Front'}
        </p>
        <p className="text-xl text-slate-800 whitespace-pre-wrap flex-1">
          {flipped ? card.answer : card.prompt}
        </p>
        {flipped && (
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            <p className="font-medium">{card.filename}</p>
            {card.quote && <p className="italic mt-1">&ldquo;{card.quote}&rdquo;</p>}
          </div>
        )}
      </div>

      {flipped ? (
        <div className="grid grid-cols-2 gap-3 mt-4">
          <button
            onClick={() => answer(false)}
            className="px-4 py-3 rounded-xl border border-red-200 text-red-700 hover:bg-red-50"
          >
            Again
          </button>
          <button
            onClick={() => answer(true)}
            className="px-4 py-3 rounded-xl bg-green-600 text-white hover:bg-green-700"
          >
            Got it
          </button>
        </div>
      ) : (
        <button
          onClick={() => setFlipped(true)}
          className="w-full mt-4 px-4 py-3 rounded-xl bg-columbia-600 text-white hover:bg-columbia-700"
        >
          Show answer
        </button>
      )}
    </div>
  );
}
