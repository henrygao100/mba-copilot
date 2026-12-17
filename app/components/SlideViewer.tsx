'use client';

import { ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { bulletsOf, type Deck } from '@/lib/study';

interface Props {
  deck: Deck;
  onExit: () => void;
}

/** Page through a deck of summary slides; the last slide holds the key takeaways. */
export default function SlideViewer({ deck, onExit }: Props) {
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const last = deck.items.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, last));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  const slide = deck.items[index];

  const copyAll = async () => {
    const text = deck.items
      .map((item, i) => `${i + 1}. ${item.prompt}\n${bulletsOf(item).map((b) => `- ${b}`).join('\n')}`)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(`${deck.title}\n\n${text}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused; the slides are still on screen.
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-6">
      <div className="flex items-center justify-between text-sm text-slate-500 mb-3 gap-3">
        <button onClick={onExit} className="hover:underline flex-shrink-0">
          ← Back to my decks
        </button>
        <button
          onClick={copyAll}
          className="flex items-center gap-1 hover:text-columbia-600 flex-shrink-0"
          title="Copy every slide as plain text, to paste into PowerPoint or a document"
        >
          <Copy className="w-4 h-4" />
          {copied ? 'Copied' : 'Copy as text'}
        </button>
      </div>
      <p className="text-xs text-slate-500 mb-3 break-words">{deck.title}</p>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8 min-h-[320px] flex flex-col">
        <h2 className="text-2xl font-semibold text-slate-800 mb-5">{slide.prompt}</h2>
        <ul className="space-y-3 flex-1 list-disc pl-6 text-lg text-slate-700">
          {bulletsOf(slide).map((bullet, i) => (
            <li key={i}>{bullet}</li>
          ))}
        </ul>
        {slide.filename && (
          <p className="mt-6 pt-3 border-t border-slate-100 text-xs text-slate-500 break-words">
            Source: {slide.filename}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between mt-4">
        <button
          onClick={() => setIndex((i) => Math.max(i - 1, 0))}
          disabled={index === 0}
          className="flex items-center gap-1 px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>
        <span className="text-sm text-slate-500">
          Slide {index + 1} of {deck.items.length}
        </span>
        <button
          onClick={() => setIndex((i) => Math.min(i + 1, last))}
          disabled={index === last}
          className="flex items-center gap-1 px-4 py-2 bg-columbia-600 text-white rounded-lg hover:bg-columbia-700 disabled:opacity-40"
        >
          Next <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
