import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGAIN_GAP,
  MAX_DECKS,
  addDeck,
  bulletsOf,
  deckTitle,
  documentsIn,
  scopeName,
  slideLayout,
  studyFolders,
  firstTimeRight,
  isDone,
  parseDecks,
  rate,
  shuffled,
  startSession,
  toItems,
  MAX_TOPIC_SETS,
  addTopicSet,
  parseTopicSets,
  topicsKey,
  type Deck,
} from './study.ts';

const item = { prompt: 'Moat', answer: 'A durable advantage', quote: 'durable', filename: 'a.pdf', passageId: 'a_chunk_0' };
const deck = (id: string, over: Partial<Deck> = {}): Deck => ({
  id,
  kind: 'flashcards',
  title: id,
  createdAt: '2026-01-01',
  items: [item],
  folder: '',
  ...over,
});

test('flashcards read front and back, questions read question and answer', () => {
  const [card] = toItems('flashcards', [{ front: ' Moat ', back: 'Edge', quote: 'q', filename: 'a.pdf', passage_id: 'p' }]);
  assert.deepEqual(card, { prompt: 'Moat', answer: 'Edge', quote: 'q', filename: 'a.pdf', passageId: 'p' });
  const [question] = toItems('questions', [{ question: 'Why?', answer: 'Because', quote: 'q' }]);
  assert.equal(question.prompt, 'Why?');
  assert.equal(question.filename, '');
});

test('items missing their prompt or answer are left out', () => {
  assert.deepEqual(toItems('flashcards', [{ front: 'x' }, { back: 'y' }, { front: 1, back: 2 }]), []);
  assert.equal(toItems('questions', [{ front: 'x', back: 'y' }]).length, 0);
});

test('saved decks round-trip', () => {
  assert.deepEqual(parseDecks(JSON.stringify([deck('a')])), [deck('a')]);
});

test('broken or malformed saved decks are ignored', () => {
  assert.deepEqual(parseDecks(null), []);
  assert.deepEqual(parseDecks('{nope'), []);
  assert.deepEqual(parseDecks('{"a":1}'), []);
  const bad = [null, 3, { id: 'x' }, deck('k', { kind: 'quiz' as never }), deck('e', { items: [] }), deck('good')];
  assert.deepEqual(parseDecks(JSON.stringify(bad)).map((d) => d.id), ['good']);
});

test('a saved item with a missing quote is kept, one with no answer is dropped', () => {
  const raw = JSON.stringify([deck('a', { items: [{ prompt: 'p', answer: 'a' } as never, { prompt: 'p', answer: '' } as never] })]);
  const [saved] = parseDecks(raw);
  assert.equal(saved.items.length, 1);
  assert.equal(saved.items[0].quote, '');
});

test('adding a deck puts it first, replaces the same one and keeps only the newest', () => {
  assert.deepEqual(addDeck([deck('a'), deck('b')], deck('c')).map((d) => d.id), ['c', 'a', 'b']);
  assert.deepEqual(addDeck([deck('a'), deck('b')], deck('b')).map((d) => d.id), ['b', 'a']);
  const many = Array.from({ length: MAX_DECKS }, (_, i) => deck(`d${i}`));
  const next = addDeck(many, deck('new'));
  assert.equal(next.length, MAX_DECKS);
  assert.equal(next[0].id, 'new');
  assert.ok(!next.some((d) => d.id === `d${MAX_DECKS - 1}`));
});

test('a deck is titled by what it covers, with its topic when it has one', () => {
  const when = new Date(2026, 0, 5);
  assert.match(deckTitle('questions', ' pricing ', 'Gen AI/Session 1', when), /^Questions: Gen AI\/Session 1 · pricing \(/);
  assert.match(deckTitle('flashcards', '', 'a.pdf', when), /^Flashcards: a\.pdf \(/);
});

test('a deck from ticked documents is named by the document or the count', () => {
  assert.equal(scopeName('', ['a.pdf']), 'a.pdf');
  assert.equal(scopeName('', ['a', 'b', 'c']), '3 documents');
  assert.equal(scopeName('Gen AI/Session 1', ['a', 'b']), 'Gen AI/Session 1');
});

const files = [
  { filename: 'Gen AI/Session 10/slides.pdf' },
  { filename: 'Gen AI/Session 2/slides.pdf' },
  { filename: 'Gen AI/Session 2/notes/extra.pdf' },
  { filename: 'Strategy.pdf' },
];

test('study folders are every folder holding documents, by full path, in natural order', () => {
  assert.deepEqual(studyFolders(files), ['Gen AI', 'Gen AI/Session 2', 'Gen AI/Session 2/notes', 'Gen AI/Session 10']);
  assert.deepEqual(studyFolders([{ filename: 'Strategy.pdf' }]), []);
  assert.deepEqual(studyFolders([]), []);
});

test('a folder holds its own documents and those in the folders inside it, not look-alikes', () => {
  assert.equal(documentsIn(files, 'Gen AI').length, 3);
  assert.equal(documentsIn(files, 'Gen AI/Session 2').length, 2);
  assert.equal(documentsIn(files, 'Gen AI/Session 1').length, 0);
  assert.equal(documentsIn(files, 'Gen').length, 0);
});

test('slides read a title and bullets, one per line', () => {
  const [slide] = toItems('slides', [{ title: ' Pricing ', answer: 'One\n\n Two \n', filename: 'a.pdf, b.pdf', quote: '' }]);
  assert.equal(slide.prompt, 'Pricing');
  assert.deepEqual(bulletsOf(slide), ['One', 'Two']);
  assert.equal(slide.filename, 'a.pdf, b.pdf');
  assert.equal(toItems('slides', [{ front: 'x', back: 'y' }]).length, 0);
});

test('saved slide decks are kept and titled as slides', () => {
  const saved = deck('s', { kind: 'slides' });
  assert.equal(parseDecks(JSON.stringify([saved]))[0].kind, 'slides');
  assert.match(deckTitle('slides', '', 'Macroeconomics', new Date(2026, 0, 5)), /^Slides: Macroeconomics \(/);
});

test('a saved deck without a folder (an older one) reads as from ticked documents', () => {
  const older: Partial<Deck> = deck('a');
  delete older.folder;
  assert.equal(parseDecks(JSON.stringify([older]))[0].folder, '');
  assert.equal(parseDecks(JSON.stringify([deck('b', { folder: 'Gen AI' })]))[0].folder, 'Gen AI');
});

test('shuffling keeps every item exactly once', () => {
  assert.deepEqual([...shuffled(6)].sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(shuffled(3, () => 0), [1, 2, 0]);
  assert.deepEqual(shuffled(0), []);
});

test('rating well removes the item and records it', () => {
  const s = rate(startSession([0, 1, 2]), true, true);
  assert.deepEqual(s, { queue: [1, 2], got: [0], missed: [] });
});

test('with repeat, a poor rating brings the card back a few cards later', () => {
  let s = startSession([0, 1, 2, 3, 4, 5]);
  s = rate(s, false, true);
  assert.deepEqual(s.queue, [1, 2, 3, 0, 4, 5]);
  assert.equal(AGAIN_GAP, 3);
  assert.deepEqual(s.missed, [0]);
  assert.equal(isDone(s), false);
});

test('a repeated card that is the last one comes straight back', () => {
  assert.deepEqual(rate(startSession([7]), false, true).queue, [7]);
});

test('without repeat, a poor rating just moves on', () => {
  const s = rate(startSession([0, 1]), false, false);
  assert.deepEqual(s, { queue: [1], got: [], missed: [0] });
});

test('a card missed and then got counts as missed for the score but also as got', () => {
  let s = startSession([0, 1]);
  s = rate(s, false, true);
  s = rate(s, true, true);
  s = rate(s, true, true);
  assert.equal(isDone(s), true);
  assert.deepEqual([...s.got].sort(), [0, 1]);
  assert.deepEqual(s.missed, [0]);
  assert.equal(firstTimeRight(s, 2), 1);
});

test('missing the same card twice records it once', () => {
  let s = startSession([0]);
  s = rate(s, false, true);
  s = rate(s, false, true);
  assert.deepEqual(s.missed, [0]);
});

test('rating an empty session changes nothing', () => {
  const s = startSession([]);
  assert.equal(rate(s, true, true), s);
});

test('the same documents ticked in any order share one topics key', () => {
  assert.equal(topicsKey(['b', 'a']), topicsKey(['a', 'b']));
  assert.notEqual(topicsKey(['a']), topicsKey(['a', 'b']));
});

test('saved topic sets round-trip and malformed ones are ignored', () => {
  const sets = [{ key: 'a|b', topics: ['Pricing', 'Moats'] }];
  assert.deepEqual(parseTopicSets(JSON.stringify(sets)), sets);
  assert.deepEqual(parseTopicSets(null), []);
  assert.deepEqual(parseTopicSets('{nope'), []);
  assert.deepEqual(parseTopicSets(JSON.stringify([null, { key: '', topics: ['x'] }, { key: 'k', topics: [] }, { key: 'k', topics: [1, ' '] }])), []);
  assert.deepEqual(parseTopicSets(JSON.stringify([{ key: 'k', topics: ['x', 2, 'y'] }])), [{ key: 'k', topics: ['x', 'y'] }]);
});

test('adding a topic set replaces the same documents and keeps only the newest', () => {
  const a = { key: 'a', topics: ['1'] };
  assert.deepEqual(addTopicSet([a, { key: 'b', topics: ['2'] }], { key: 'b', topics: ['3'] }).map((s) => s.topics[0]), ['3', '1']);
  const many = Array.from({ length: MAX_TOPIC_SETS }, (_, i) => ({ key: `k${i}`, topics: ['x'] }));
  const next = addTopicSet(many, { key: 'new', topics: ['y'] });
  assert.equal(next.length, MAX_TOPIC_SETS);
  assert.equal(next[0].key, 'new');
});

test('a deck of slides opens on a cover, closes on the takeaways, and the rest are body slides', () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => slideLayout(i, 4)), ['cover', 'body', 'body', 'takeaways']);
  assert.deepEqual([0, 1, 2].map((i) => slideLayout(i, 3)), ['cover', 'body', 'takeaways']);
});

test('a deck too short to have a cover and takeaways is all body slides', () => {
  assert.deepEqual([0, 1].map((i) => slideLayout(i, 2)), ['body', 'body']);
  assert.equal(slideLayout(0, 1), 'body');
});
