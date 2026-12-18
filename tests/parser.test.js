'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { parseChromaticTab, noteName } = require('../src/parser.js');

const EXAMPLE = path.join(__dirname, '..', 'examples', 'chromatic-example-tabs.txt');

function parse(text) {
  const original = console.warn;
  const warnings = [];
  console.warn = (message) => warnings.push(String(message));
  try {
    return { result: parseChromaticTab(text), warnings };
  } finally {
    console.warn = original;
  }
}

function itemsOf(result) {
  return result.lines.flatMap((line) => line.items);
}

function notesOf(result) {
  return itemsOf(result).filter((item) => item.kind === 'note');
}

function namesOf(items) {
  return items.map((item) => (item.kind === 'bar' ? '|' : noteName(item.pitch)));
}

test('the chromatic example parses into 38 notes and no errors', () => {
  const { result, warnings } = parse(fs.readFileSync(EXAMPLE, 'utf8'));

  assert.equal(result.noteCount, 38);
  assert.equal(notesOf(result).length, 38);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(warnings, []);

  assert.deepEqual(result.lines.map((line) => line.number), [5, 6, 7, 8, 9]);
  assert.ok(result.lines.every((line) => line.items.length > 0));

  assert.deepEqual(namesOf(result.lines[0].items), [
    'A4', 'A5', 'A5', 'G5', 'G5', 'G5', 'A5', 'G5', 'G5', 'F5', 'F5',
  ]);

  const notes = notesOf(result);
  assert.ok(notes.filter((note) => note.text === '+3*').every((note) => noteName(note.pitch) === 'Ab4'));
  assert.ok(notes.filter((note) => note.text === '+6').every((note) => noteName(note.pitch) === 'E5'));

  const pitches = notes.map((note) => note.pitch);
  assert.equal(noteName(Math.min(...pitches)), 'G4');
  assert.equal(noteName(Math.max(...pitches)), 'A5');
});

test('noteName spells notes like the tuning files', () => {
  assert.equal(noteName(53), 'F3');
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(61), 'C#4');
  assert.equal(noteName(63), 'Eb4');
  assert.equal(noteName(66), 'F#4');
  assert.equal(noteName(68), 'Ab4');
  assert.equal(noteName(70), 'Bb4');
  assert.equal(noteName(71), 'B4');
  assert.equal(noteName(96), 'C7');
});

test('a tab and a run of spaces start a new group, and a bar stays in place', () => {
  const { result } = parse('-3 7   +3*\t-6 | +6');
  const items = itemsOf(result);

  assert.deepEqual(namesOf(items), ['A4', 'G5', 'Ab4', 'F5', '|', 'E5']);
  assert.deepEqual(items.map((item) => item.group), [0, 0, 1, 2, 2, 2]);
  assert.deepEqual(items.map((item) => item.column), [1, 4, 8, 12, 15, 17]);
  assert.deepEqual(items.map((item) => item.kind), ['note', 'note', 'note', 'note', 'bar', 'note']);

  const attached = itemsOf(parse('-3|+6 7||7').result);
  assert.deepEqual(namesOf(attached), ['A4', '|', 'E5', 'G5', '|', '|', 'G5']);
  assert.deepEqual(attached.map((item) => item.column), [1, 3, 4, 7, 8, 9, 10]);
});

test('Windows line endings, non-breaking spaces and typographic signs parse like the plain form', () => {
  const plain = parse('-3 -7 +3*\n-3\' x');
  const decorated = parse('\uFEFF−3\u00A0−7\u00A0+3*\r\n−3’ x');

  assert.deepEqual(decorated.result.lines, plain.result.lines);
  assert.deepEqual(decorated.result.errors, plain.result.errors);
  assert.deepEqual(namesOf(itemsOf(plain.result)), ['A4', 'A5', 'Ab4']);
  assert.deepEqual(plain.result.errors, [
    { line: 2, column: 1, text: "-3'" },
    { line: 2, column: 5, text: 'x' },
  ]);
});

test('anything but notes and bars is an error with its line and column', () => {
  const word = parse('# комментарий\nля\n+6 4a -6');

  assert.deepEqual(word.result.errors, [
    { line: 2, column: 1, text: 'ля' },
    { line: 3, column: 4, text: '4a' },
  ]);
  assert.deepEqual(namesOf(itemsOf(word.result)), ['E5', 'F5']);
  assert.equal(word.result.noteCount, 2);
  assert.equal(word.warnings.length, 1);
  assert.match(word.warnings[0], /2 errors/);

  const bend = parse("-3'");
  assert.deepEqual(bend.result.errors, [{ line: 1, column: 1, text: "-3'" }]);
  assert.deepEqual(bend.result.lines, []);
});

test('empty input gives no notes and no errors', () => {
  for (const text of ['', '   \n\t\n', '# только комментарий\n\n']) {
    const { result, warnings } = parse(text);
    assert.deepEqual(result, { lines: [], errors: [], noteCount: 0 });
    assert.deepEqual(warnings, []);
  }
});

test('the input is read as a 12-hole solo-tuned chromatic in C', () => {
  const solo = [
    ['C4', 'C#4', 'D4', 'Eb4'],
    ['E4', 'F4', 'F4', 'F#4'],
    ['G4', 'Ab4', 'A4', 'Bb4'],
    ['C5', 'C#5', 'B4', 'C5'],
    ['C5', 'C#5', 'D5', 'Eb5'],
    ['E5', 'F5', 'F5', 'F#5'],
    ['G5', 'Ab5', 'A5', 'Bb5'],
    ['C6', 'C#6', 'B5', 'C6'],
    ['C6', 'C#6', 'D6', 'Eb6'],
    ['E6', 'F6', 'F6', 'F#6'],
    ['G6', 'Ab6', 'A6', 'Bb6'],
    ['C7', 'C#7', 'B6', 'C7'],
  ];
  const tab = solo.map((_, index) => {
    const hole = index + 1;
    return `${hole} +${hole}* -${hole} -${hole}*`;
  });
  const { result } = parse(tab.join('\n'));

  assert.deepEqual(result.errors, []);
  assert.deepEqual(notesOf(result).map((note) => noteName(note.pitch)), solo.flat());

  const scale = new Set(notesOf(result).map((note) => note.pitch));
  for (let pitch = 60; pitch <= 96; pitch += 1) {
    assert.ok(scale.has(pitch), noteName(pitch));
  }

  const beyond = parse('12 13 -13* 0').result;
  assert.deepEqual(beyond.errors, [
    { line: 1, column: 4, text: '13' },
    { line: 1, column: 7, text: '-13*' },
    { line: 1, column: 12, text: '0' },
  ]);
  assert.deepEqual(namesOf(itemsOf(beyond)), ['C7']);
});
