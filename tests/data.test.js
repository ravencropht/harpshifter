'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const data = require('../src/data.js');

const byName = Object.fromEntries(data.tunings.map((tuning) => [tuning.name, tuning]));

test('data.js holds every tuning file in file-name order', () => {
  const files = fs.readdirSync(path.join(ROOT, 'tunings')).filter((file) => file.endsWith('.yaml')).sort();
  assert.deepEqual(data.tunings.map((tuning) => tuning.name), files.map((file) => file.replace(/\.yaml$/, '')));

  const known = {
    'harmonic-minor': { keyLabel: 'Dm', blowBendHoles: [9, 10], overbendHoles: [], first: 62 },
    'melody-maker': { keyLabel: 'C', blowBendHoles: [], overbendHoles: [], first: 53 },
    'natural-minor': { keyLabel: 'Am', blowBendHoles: [9, 10], overbendHoles: [], first: 62 },
    'paddy-richter': { keyLabel: 'C', blowBendHoles: [8, 9, 10], overbendHoles: [4, 5, 6], first: 60 },
    richter: { keyLabel: 'C', blowBendHoles: [8, 9, 10], overbendHoles: [4, 5, 6], first: 60 },
  };

  for (const tuning of data.tunings) {
    assert.equal(tuning.holes, 10, tuning.name);
    assert.equal(tuning.blow.length, 10, tuning.name);
    assert.equal(tuning.draw.length, 10, tuning.name);
    const expected = known[tuning.name];
    if (expected === undefined) {
      continue;
    }
    assert.equal(tuning.keyLabel, expected.keyLabel, tuning.name);
    assert.deepEqual(tuning.blowBendHoles, expected.blowBendHoles, tuning.name);
    assert.deepEqual(tuning.overbendHoles, expected.overbendHoles, tuning.name);
    assert.equal(tuning.blow[0], expected.first, `${tuning.name}: note of hole 1 on blow`);
  }

  assert.deepEqual(byName.richter.blow, [60, 64, 67, 72, 76, 79, 84, 88, 91, 96]);
  assert.deepEqual(byName.richter.draw, [62, 67, 71, 74, 77, 81, 83, 86, 89, 93]);
  assert.equal(byName['natural-minor'].keyRoot, 9);
  assert.equal(byName['natural-minor'].keyMinor, true);
  assert.equal(byName['harmonic-minor'].keyRoot, 2);
  assert.equal(byName.richter.keyMinor, false);
});

test('exampleText is the content of the chromatic example file', () => {
  const content = fs.readFileSync(path.join(ROOT, 'examples', 'chromatic-example-tabs.txt'), 'utf8');
  assert.equal(data.exampleText, content);
});

test('build.py reports an invalid tuning file with its file name and line', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harpshifter-tunings-'));
  const outputPath = path.join(dir, 'data.js');

  try {
    const broken = ['name: broken', 'key: C', 'holes: 10', 'blow: [C4, H4]', 'draw: [D4]', 'blow_bend_holes: []', 'overbend_holes: []', ''].join('\n');
    const valid = ['name: valid', 'key: Dm', 'holes: 2', 'blow: [D4, F4]', 'draw: [E4, A4]', 'blow_bend_holes: [2]', 'overbend_holes: []', ''].join('\n');
    fs.writeFileSync(path.join(dir, 'broken.yaml'), broken);
    fs.writeFileSync(path.join(dir, 'valid.yaml'), valid);

    const result = spawnSync('python3', [path.join(ROOT, 'build.py'), dir, outputPath], { encoding: 'utf8' });
    if (result.error) {
      throw result.error;
    }

    assert.equal(result.status, 1);
    const report = result.stdout + result.stderr;
    assert.match(report, /broken\.yaml:4: /);

    const written = fs.readFileSync(outputPath, 'utf8');
    assert.match(written, /"name": "valid"/);
    assert.doesNotMatch(written, /"name": "broken"/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
