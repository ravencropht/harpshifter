'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const data = require('../src/data.js');
const { convertText } = require('../src/render.js');

function convert(text) {
  const original = console.warn;
  const warnings = [];
  console.warn = (message) => warnings.push(String(message));
  try {
    return { view: convertText(text, data.tunings), warnings };
  } finally {
    console.warn = original;
  }
}

test('a hole beyond the twelfth stops the conversion and is listed with its place', () => {
  const { view, warnings } = convert('7 7 -7\n13 -6');

  assert.deepEqual(view.rows, []);
  assert.deepEqual([view.message, view.messageIsError], [null, false]);
  assert.deepEqual(view.errors, ['Строка 2, позиция 1: «13»']);
  assert.equal(view.parsedText, '1: G5 G5 A5\n2: F5');
  assert.deepEqual(warnings.map((warning) => /\d+ errors/.exec(warning)[0]), ['1 errors']);
});

test('chord-like runs of digits are not notes and stop the conversion', () => {
  const { view } = convert('123 -123');

  assert.deepEqual(view.rows, []);
  assert.deepEqual(view.errors, ['Строка 1, позиция 1: «123»', 'Строка 1, позиция 5: «-123»']);
  assert.equal(view.parsedText, '');
});

test('the example and empty input go through the page logic as on the page', () => {
  const example = convert(data.exampleText);

  assert.deepEqual([example.view.message, example.view.messageIsError, example.view.errors], [null, false, []]);
  assert.equal(example.view.rows.length, 2 * data.tunings.length);
  assert.deepEqual(example.view.rows.map((row) => row.rank), Array.from({ length: example.view.rows.length }, (_, index) => index + 1));
  assert.equal(example.view.parsedText.split('\n')[0], '5: A4 A5 A5 G5 G5 G5 A5 G5 G5 F5 F5');
  assert.deepEqual(example.warnings, []);

  assert.deepEqual(convert('').view, {
    message: 'Вставьте табы',
    messageIsError: false,
    errors: [],
    parsedText: '',
    rows: [],
  });
});
