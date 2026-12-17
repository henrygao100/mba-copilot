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

/**
 * Practice questions: the student types an answer, then reads a concise model answer and
 * marks themselves. Nothing is graded by the AI.
 */
export default function QuizSession({ deck, onExit }: Props) {
  const [session, setSession] = useState<Session>(() => startSession(shuffled(deck.items.length)));
  const [total, setTotal] = useState(deck.items.length);
  const [typed, setTyped] = useState('');
  const [revealed, setRevealed] = useState(false);

  const restart = (order: number[]) => {
    setSession(startSession(order));
    setTotal(order.length);
    setTyped('');
    setRevealed(false);
  };

  const mark = (good: boolean) => {
    setSession((s) => rate(s, good, false));
    setTyped('');
    setRevealed(false);
  };

  if (isDone(session)) {
    const right = firstTimeRight(session, total);
    return (
      <div className="max-w-2xl mx-auto py-10">
        <h2 className="text-2xl font-semibold text-slate-800 text-center mb-2">Quiz finished</h2>
        <p className="text-slate-600 text-center mb-6">
          You marked {right} of {total} as right.
        </p>

        {session.missed.length > 0 && (
          <div className="space-y-3 mb-6">
            <h3 className="font-semibold text-slate-700">To review</h3>
            {session.missed.map((i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="font-medium text-slate-800">{deck.items[i].prompt}</p>
                <p className="text-slate-700 mt-2 whitespace-pre-wrap">{deck.items[i].answer}</p>
                <p className="text-xs text-slate-500 mt-2">{deck.items[i].filename}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-3">
          {session.missed.length > 0 && (
            <button
              onClick={() => restart(shuffled(session.missed.length).map((i) => session.missed[i]))}
              className="px-4 py-2 bg-columbia-600 text-white rounded-lg hover:bg-columbia-700"
            >
              Retry the {session.missed.length} I missed
            </button>
          )}
          <button
            onClick={() => restart(shuffled(deck.items.length))}
            className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100"
          >
            Take the whole quiz again
          </button>
          <button onClick={onExit} className="px-4 py-2 text-slate-600 hover:underline">
            Back to my decks
          </button>
        </div>
      </div>
    );
  }

  const question = deck.items[session.queue[0]];
  const number = total - session.queue.length + 1;

  return (
    <div className="max-w-2xl mx-auto py-6">
      <div className="flex items-center justify-between text-sm text-slate-500 mb-3">
        <button onClick={onExit} className="hover:underline">
          ← Back to my decks
        </button>
        <span>
          Question {number} of {total}
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <p className="text-lg text-slate-800 whitespace-pre-wrap">{question.prompt}</p>

        <label className="block mt-5 text-sm font-medium text-slate-600" htmlFor="quiz-answer">
          Your answer
        </label>
        <textarea
          id="quiz-answer"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          readOnly={revealed}
          rows={5}
          placeholder="Type your answer here, then check it against the model answer."
          className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-columbia-500 read-only:bg-slate-50"
        />

        {revealed && (
          <div className="mt-5 rounded-lg border border-columbia-200 bg-columbia-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-columbia-700 mb-1">
              Model answer
            </p>
            <p className="text-slate-800 whitespace-pre-wrap">{question.answer}</p>
            <div className="mt-3 pt-3 border-t border-columbia-100 text-xs text-slate-500">
              <p className="font-medium">{question.filename}</p>
              {question.quote && <p className="italic mt-1">&ldquo;{question.quote}&rdquo;</p>}
            </div>
          </div>
        )}
      </div>

      {revealed ? (
        <div className="mt-4">
          <p className="text-sm text-slate-600 mb-2">Compare your answer. How did you do?</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => mark(false)}
              className="px-4 py-3 rounded-xl border border-red-200 text-red-700 hover:bg-red-50"
            >
              I missed it
            </button>
            <button
              onClick={() => mark(true)}
              className="px-4 py-3 rounded-xl bg-green-600 text-white hover:bg-green-700"
            >
              I got it
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setRevealed(true)}
          className="w-full mt-4 px-4 py-3 rounded-xl bg-columbia-600 text-white hover:bg-columbia-700"
        >
          Show model answer
        </button>
      )}
    </div>
  );
}
