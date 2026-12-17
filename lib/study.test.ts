import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGAIN_GAP,
  MAX_DECKS,
  addDeck,
  deckTitle,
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

test('a deck is titled by its topic, else its document, else the document count', () => {
  const when = new Date(2026, 0, 5);
  assert.match(deckTitle('questions', ' pricing ', ['a.pdf'], when), /^Questions: pricing \(/);
  assert.match(deckTitle('flashcards', '', ['a.pdf'], when), /^Flashcards: a\.pdf \(/);
  assert.match(deckTitle('flashcards', '', ['a', 'b', 'c'], when), /^Flashcards: 3 documents \(/);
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
