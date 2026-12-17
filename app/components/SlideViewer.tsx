'use client';

import { ChevronLeft, ChevronRight, Copy, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { bulletsOf, slideLayout, type Deck, type StudyItem } from '@/lib/study';

interface Props {
  deck: Deck;
  onExit: () => void;
}

// Sizes are in cqw (a percentage of the slide's own width), so a slide looks the same at any
// size, fullscreen included; the floor keeps text readable on a phone.
const size = (cqw: number, floor: number) => ({ fontSize: `max(${floor}px, ${cqw}cqw)` });

/** The first slide: the class and what the deck covers, on Columbia blue. */
function Cover({ slide, deck }: { slide: StudyItem; deck: Deck }) {
  return (
    <div className="h-full flex flex-col justify-center bg-gradient-to-br from-columbia-900 to-columbia-600 text-white px-[7%]">
      {deck.folder && (
        <p className="uppercase tracking-widest text-columbia-200 mb-[2%]" style={size(1.5, 11)}>
          {deck.folder}
        </p>
      )}
      <h2 className="font-semibold leading-tight mb-[3%]" style={size(4.6, 22)}>
        {slide.prompt}
      </h2>
      <div className="h-1 w-[12%] bg-amber-400 mb-[3%]" />
      <ul className="space-y-[1.2%] text-columbia-50" style={size(2.3, 13)}>
        {bulletsOf(slide).map((bullet, i) => (
          <li key={i}>{bullet}</li>
        ))}
      </ul>
    </div>
  );
}

/** A teaching slide: a blue title bar and square-bulleted points on white. */
function Body({ slide }: { slide: StudyItem }) {
  return (
    <div className="h-full flex flex-col bg-white">
      <div className="bg-columbia-800 border-b-4 border-amber-400 text-white px-[5%] py-[2.2%]">
        <h2 className="font-semibold leading-tight" style={size(3.2, 17)}>
          {slide.prompt}
        </h2>
      </div>
      <ul className="flex-1 overflow-y-auto space-y-[1.8%] px-[6%] py-[3.5%] text-slate-800" style={size(2.4, 14)}>
        {bulletsOf(slide).map((bullet, i) => (
          <li key={i} className="flex gap-[2%]">
            <span className="mt-[0.55em] h-[0.45em] w-[0.45em] flex-shrink-0 bg-columbia-600" />
            <span>{bullet}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The last slide: the points to remember, numbered. */
function Takeaways({ slide }: { slide: StudyItem }) {
  return (
    <div className="h-full flex flex-col bg-columbia-50">
      <div className="bg-columbia-900 border-b-4 border-amber-400 text-white px-[5%] py-[2.2%]">
        <h2 className="font-semibold leading-tight" style={size(3.2, 17)}>
          {slide.prompt}
        </h2>
      </div>
      <ol className="flex-1 overflow-y-auto space-y-[2%] px-[6%] py-[3.5%] text-slate-800" style={size(2.4, 14)}>
        {bulletsOf(slide).map((bullet, i) => (
          <li key={i} className="flex items-start gap-[2.5%]">
            <span
              className="flex-shrink-0 rounded-full bg-columbia-700 text-white font-semibold text-center leading-[2em] w-[2em]"
              style={size(2, 12)}
            >
              {i + 1}
            </span>
            <span className="pt-[0.2em]">{bullet}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Page through a deck of summary slides in the style of a course deck. */
export default function SlideViewer({ deck, onExit }: Props) {
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const last = deck.items.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === ' ') setIndex((i) => Math.min(i + 1, last));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    const onFullscreen = () => setFullscreen(document.fullscreenElement === stage.current);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [last]);

  const slide = deck.items[index];
  const layout = slideLayout(index, deck.items.length);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.current?.requestFullscreen?.();
  };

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
    <div className="max-w-4xl mx-auto py-6">
      <div className="flex items-center justify-between text-sm text-slate-500 mb-3 gap-3">
        <button onClick={onExit} className="hover:underline flex-shrink-0">
          ← Back to my decks
        </button>
        <div className="flex items-center gap-4">
          <button
            onClick={copyAll}
            className="flex items-center gap-1 hover:text-columbia-600"
            title="Copy every slide as plain text, to paste into PowerPoint or a document"
          >
            <Copy className="w-4 h-4" />
            {copied ? 'Copied' : 'Copy as text'}
          </button>
          <button
            onClick={toggleFullscreen}
            className="flex items-center gap-1 hover:text-columbia-600"
            title="Show the slides full screen"
          >
            <Maximize2 className="w-4 h-4" />
            Present
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500 mb-3 break-words">{deck.title}</p>

      <div
        ref={stage}
        className={fullscreen ? 'h-screen w-screen bg-black flex flex-col items-center justify-center gap-4 p-4' : ''}
      >
        <div
          className="w-full aspect-video overflow-hidden rounded-xl border border-slate-200 shadow-md flex flex-col bg-white"
          style={{
            containerType: 'inline-size',
            maxWidth: fullscreen ? 'calc((100vh - 6rem) * 16 / 9)' : undefined,
          }}
        >
          <div className="flex-1 min-h-0">
            {layout === 'cover' && <Cover slide={slide} deck={deck} />}
            {layout === 'body' && <Body slide={slide} />}
            {layout === 'takeaways' && <Takeaways slide={slide} />}
          </div>
          <div
            className="flex items-center justify-between gap-4 bg-slate-100 border-t border-slate-200 px-[3%] py-[0.8%] text-slate-500"
            style={size(1.2, 10)}
          >
            <span className="truncate">{slide.filename && `Source: ${slide.filename}`}</span>
            <span className="flex-shrink-0">
              {index + 1} / {deck.items.length}
            </span>
          </div>
        </div>

        {fullscreen && (
          <button
            onClick={toggleFullscreen}
            className="flex items-center gap-1 text-sm text-slate-300 hover:text-white"
          >
            <Minimize2 className="w-4 h-4" /> Exit full screen
          </button>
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
          Slide {index + 1} of {deck.items.length} · use the arrow keys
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
