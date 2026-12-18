'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const data = require('../src/data.js');
const { parseChromaticTab, noteName } = require('../src/parser.js');
const {
  layoutFor,
  keyLabelFor,
  evaluate,
  recommend,
  difficultyNotes,
  formatRowText,
  formatTableText,
} = require('../src/engine.js');

const ROOT = path.join(__dirname, '..');
const byName = Object.fromEntries(data.tunings.map((tuning) => [tuning.name, tuning]));

function parseExample() {
  return parseChromaticTab(fs.readFileSync(path.join(ROOT, 'examples', 'chromatic-example-tabs.txt'), 'utf8'));
}

function solve(tab, name, k = 0) {
  return evaluate(parseChromaticTab(tab).lines, byName[name])[k];
}

function outcome(variant) {
  return { shift: variant.shift, difficulty: variant.difficulty, lines: variant.lines };
}

function holeTokens(layout, hole) {
  return layout.holes[hole - 1].tokens;
}

test('richter in C derives bends and overbends from the two reeds of each hole', () => {
  const layout = layoutFor(byName.richter, 0);

  assert.equal(layout.key, 'C');
  assert.deepEqual(holeTokens(layout, 3).map((token) => token.text), ['3', '-3', "-3'", "-3''", "-3'''"]);
  const triple = holeTokens(layout, 3).find((token) => token.text === "-3'''");
  assert.equal(noteName(triple.pitch), 'Ab4');
  assert.equal(triple.kind, 'draw-bend');
  assert.equal(triple.cost, 1);

  const overblow = holeTokens(layout, 6).find((token) => token.text === '6*');
  assert.equal(noteName(overblow.pitch), 'Bb5');
  assert.equal(overblow.kind, 'overbend');
  assert.equal(overblow.cost, 3);

  assert.deepEqual(holeTokens(layout, 2).map((token) => token.text), ['2', '-2', "-2'", "-2''"]);
  assert.deepEqual(holeTokens(layout, 1).map((token) => token.text), ['1', '-1', "-1'"]);
  assert.deepEqual(holeTokens(layout, 7).map((token) => token.text), ['7', '-7']);
  assert.deepEqual(holeTokens(layout, 10).map((token) => token.text), ['10', '-10', "10'", "10''"]);

  assert.deepEqual(layout.byPitch.get(68).map((token) => token.text), ["-3'''"]);
});

test('paddy-richter in C changes the blow note of hole 3 and has no Ab4', () => {
  const layout = layoutFor(byName['paddy-richter'], 0);

  assert.equal(noteName(holeTokens(layout, 3)[0].pitch), 'A4');
  assert.deepEqual(holeTokens(layout, 3).map((token) => token.text), ['3', '-3', "-3'"]);
  assert.equal(layout.byPitch.has(68), false);
});

test('natural-minor as in the file allows 9\' and not 7\'', () => {
  const layout = layoutFor(byName['natural-minor'], 0);

  const blowBend = holeTokens(layout, 9).find((token) => token.text === "9'");
  assert.equal(noteName(blowBend.pitch), 'Ab6');
  assert.equal(blowBend.kind, 'blow-bend');
  assert.equal(blowBend.cost, 3);

  assert.deepEqual(holeTokens(layout, 7).map((token) => token.text), ['7', '-7']);
  assert.equal(layout.byPitch.has(85), false);
});

test('harmonic-minor as in the file allows 10\'\'\'', () => {
  const layout = layoutFor(byName['harmonic-minor'], 0);

  const blowBend = holeTokens(layout, 10).find((token) => token.text === "10'''");
  assert.equal(noteName(blowBend.pitch), 'B6');
  assert.equal(blowBend.kind, 'blow-bend');
  assert.equal(blowBend.cost, 3);
});

test('key labels follow the key of the file and keep m for minor tunings', () => {
  assert.equal(keyLabelFor(byName['natural-minor'], 3), 'Cm');
  assert.equal(keyLabelFor(byName.richter, 2), 'D');
  assert.equal(keyLabelFor(byName.richter, 10), 'Bb');
  assert.equal(keyLabelFor(byName.richter, 0), 'C');
  assert.equal(keyLabelFor(byName['harmonic-minor'], 0), 'Dm');
  assert.equal(keyLabelFor(byName['harmonic-minor'], 7), 'Am');
  assert.equal(evaluate([], byName['natural-minor'])[5].key, 'Dm');
});

test('on equal cost the breath of the previous note decides, then the lower hole, then blow', () => {
  assert.deepEqual(outcome(solve('-1 3', 'richter')), { shift: 0, difficulty: 0, lines: ['-1 -2'] });
  assert.deepEqual(outcome(solve('4 3', 'richter')), { shift: 0, difficulty: 0, lines: ['4 3'] });
  assert.deepEqual(outcome(solve('3', 'richter')), { shift: 0, difficulty: 0, lines: ['-2'] });
});

test('the octave shift with the fewest missing notes and the lowest difficulty is used', () => {
  assert.deepEqual(outcome(solve('-2 -3 4', 'richter')), { shift: 1, difficulty: 0, lines: ['-5 -6 7'] });
  assert.deepEqual(outcome(solve('-2 -3 4 12', 'richter')), { shift: 0, difficulty: 2, lines: ["-2'' -3'' 4 10"] });
  assert.deepEqual(outcome(solve('4', 'richter')), { shift: 0, difficulty: 0, lines: ['4'] });
});

test('a note without an allowed token is X plus its name and counts as missing', () => {
  const variant = solve('-1* 12', 'richter');

  assert.equal(variant.shift, 0);
  assert.deepEqual(variant.lines, ['XEb4 10']);
  assert.deepEqual(variant.missing, [{ name: 'Eb4', count: 1 }]);
  assert.equal(variant.missingCount, 1);
  assert.equal(variant.difficulty, 10);

  const shifted = solve('-1*', 'richter');
  assert.deepEqual(outcome(shifted), { shift: 1, difficulty: 3, lines: ['4*'] });
  assert.equal(shifted.missingCount, 0);
  assert.deepEqual(shifted.counts, { overbends: 1, blowBends: 0 });
});

test('output keeps groups and bars and uses the notation of the reference example', () => {
  assert.deepEqual(outcome(solve('-1   3 | 4\t8', 'richter')), {
    shift: 0,
    difficulty: 0,
    lines: ['-1   -2 | 4   7'],
  });

  const reference = solve(['-6 6 -5', '6 -7 +7*', '-6 -5 +4* -5', '+3* -3 +3*'].join('\n'), 'richter');
  assert.deepEqual(outcome(reference), {
    shift: 0,
    difficulty: 5,
    lines: ['-5 5 -4', "5 -6 -6'", "-5 -4 -4' -4", "-3''' -3'' -3'''"],
  });

  const overbends = solve('-5* -6*', 'richter');
  assert.deepEqual(overbends.lines, ['4* 5*']);
  assert.deepEqual(overbends.counts, { overbends: 2, blowBends: 0 });
  assert.deepEqual(difficultyNotes(overbends), ['овербэнды: 2']);
});

test('the chromatic example gives one sorted table with the two best harmonicas of each tuning', () => {
  const rows = recommend(parseExample().lines, data.tunings);

  assert.equal(rows.length, 2 * data.tunings.length);
  assert.deepEqual(rows.map((row) => row.rank), Array.from({ length: rows.length }, (_, index) => index + 1));

  const harmonicas = new Set();
  data.tunings.forEach((tuning) => {
    const own = rows.filter((row) => row.tuning === tuning.name);
    assert.equal(own.length, 2, tuning.name);
    assert.notEqual(own[0].key, own[1].key, tuning.name);
    own.forEach((row) => harmonicas.add(`${row.tuning} · ${row.key}`));
  });
  assert.equal(harmonicas.size, rows.length);

  for (let index = 1; index < rows.length; index += 1) {
    const before = rows[index - 1];
    const after = rows[index];
    assert.ok(before.missingCount <= after.missingCount, `${before.rank} and ${after.rank}: missing notes`);
    if (before.missingCount === after.missingCount) {
      assert.ok(before.difficulty <= after.difficulty, `${before.rank} and ${after.rank}: difficulty`);
    }
  }

  rows.forEach((row) => {
    const tokens = row.lines.join(' ').split(/\s+/).filter(Boolean);
    assert.equal(tokens.length, 38, `${row.tuning} · ${row.key}`);
    assert.equal(row.lines.length, 5, `${row.tuning} · ${row.key}`);
  });
});

test('plain text rows and tables carry the Russian labels of the page', () => {
  const plain = { rank: 1, tuning: 'richter', key: 'C', difficulty: 0, lines: ['-4 5'], missing: [], counts: { overbends: 0, blowBends: 0 } };
  assert.equal(formatRowText(plain), '№ 1 · richter · C · сложность 0\n-4 5');

  const noted = {
    rank: 3,
    tuning: 'richter',
    key: 'C',
    difficulty: 17,
    lines: ['-4 5', '6 -7'],
    missing: [{ name: 'C#5', count: 2 }],
    counts: { overbends: 1, blowBends: 2 },
  };
  assert.equal(
    formatRowText(noted),
    '№ 3 · richter · C · сложность 17 · нет нот: C#5 ×2 · овербэнды: 1 · бенды на выдохе: 2\n-4 5\n6 -7',
  );
  assert.equal(formatTableText([plain, noted]), `${formatRowText(plain)}\n\n${formatRowText(noted)}`);

  const rows = recommend(parseExample().lines, data.tunings);
  assert.equal(formatTableText(rows), rows.map(formatRowText).join('\n\n'));
});

test('an invalid tuning record is reported and skipped', () => {
  const original = console.error;
  const errors = [];
  console.error = (message) => errors.push(String(message));
  try {
    assert.deepEqual(evaluate([], { name: 'broken' }), []);
    assert.deepEqual(recommend([], [{ name: 'broken' }, byName.richter]).map((row) => row.tuning), ['richter', 'richter']);
  } finally {
    console.error = original;
  }
  assert.equal(errors.length, 2);
  assert.match(errors[0], /broken/);
});

test('an overbend on holes 4 to 6 is an overblow, written without the minus', () => {
  const layout = layoutFor(byName.richter, 0);

  assert.deepEqual(holeTokens(layout, 4).map((token) => token.text), ['4', '-4', "-4'", '4*']);
  assert.deepEqual(holeTokens(layout, 5).map((token) => token.text), ['5', '-5', '5*']);
  assert.deepEqual(holeTokens(layout, 6).map((token) => token.text), ['6', '-6', "-6'", '6*']);

  const overblows = [4, 5, 6].map((hole) => {
    const token = holeTokens(layout, hole).find((item) => item.kind === 'overbend');
    return [token.text, noteName(token.pitch), token.breath, token.cost];
  });
  assert.deepEqual(overblows, [['4*', 'Eb5', 'blow', 3], ['5*', 'F#5', 'blow', 3], ['6*', 'Bb5', 'blow', 3]]);

  assert.deepEqual(outcome(solve('-5* -6*', 'richter')), { shift: 0, difficulty: 6, lines: ['4* 5*'] });
});

test('an overbend on a hole whose blow note is the higher one is an overdraw, written with the minus', () => {
  const layout = layoutFor(Object.assign({}, byName.richter, { overbendHoles: [7] }), 0);

  assert.deepEqual(holeTokens(layout, 7).map((token) => token.text), ['7', '-7', '-7*']);
  const overdraw = holeTokens(layout, 7).find((token) => token.kind === 'overbend');
  assert.deepEqual([overdraw.text, noteName(overdraw.pitch), overdraw.breath, overdraw.cost], ['-7*', 'C#6', 'draw', 3]);
});

test('every tuning and key derives one overbend per allowed hole from the higher reed', () => {
  data.tunings.forEach((tuning) => {
    for (let k = 0; k < 12; k += 1) {
      const layout = layoutFor(tuning, k);
      layout.holes.forEach((hole) => {
        const where = `${tuning.name} · ${layout.key} · hole ${hole.hole}`;
        const overbends = hole.tokens.filter((token) => token.kind === 'overbend');
        const allowed = tuning.overbendHoles.includes(hole.hole) && hole.blow !== hole.draw;
        const expected = allowed ? [`${hole.blow > hole.draw ? '-' : ''}${hole.hole}*`] : [];
        assert.deepEqual(overbends.map((token) => token.text), expected, where);
        overbends.forEach((token) => {
          assert.equal(token.pitch, Math.max(hole.blow, hole.draw) + 1, where);
          assert.equal(token.breath, hole.blow > hole.draw ? 'draw' : 'blow', where);
          assert.equal(token.cost, 3, where);
        });
      });
    }
  });
});

test('the table grows by two rows for each tuning, whatever the number of tunings', () => {
  const lines = parseExample().lines;
  const extra = Object.assign({}, byName.richter, { name: 'extra' });
  const base = recommend(lines, data.tunings);
  const rows = recommend(lines, data.tunings.concat([extra]));

  assert.equal(rows.length, base.length + 2);
  assert.deepEqual(rows.map((row) => row.rank), Array.from({ length: rows.length }, (_, index) => index + 1));

  const own = rows.filter((row) => row.tuning === 'extra');
  assert.deepEqual(own.map((row) => row.key), base.filter((row) => row.tuning === 'richter').map((row) => row.key));
});
