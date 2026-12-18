(function (root) {
  'use strict';

  const parser = typeof module !== 'undefined' && typeof module.exports === 'object'
    ? require('./parser.js')
    : root.HarpShifter;
  const noteName = parser.noteName;

  const COST = { natural: 0, 'draw-bend': 1, 'blow-bend': 3, overbend: 3 };
  const MISSING_COST = 10;
  const OCTAVE = 12;
  const SHIFTS = [0, 1, -1, 2, -2, 3, -3];
  const KEYS = 12;
  const NAME_STEPS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  function isValidTuning(tuning) {
    if (!tuning || typeof tuning !== 'object') {
      return false;
    }
    const isHoleList = (list) => Array.isArray(list) && list.every((hole) => Number.isInteger(hole));
    return typeof tuning.name === 'string'
      && typeof tuning.keyLabel === 'string'
      && Number.isInteger(tuning.keyRoot)
      && tuning.keyRoot >= 0 && tuning.keyRoot <= 11
      && Number.isInteger(tuning.holes) && tuning.holes >= 1
      && Array.isArray(tuning.blow) && tuning.blow.length === tuning.holes
      && Array.isArray(tuning.draw) && tuning.draw.length === tuning.holes
      && tuning.blow.every(Number.isInteger) && tuning.draw.every(Number.isInteger)
      && isHoleList(tuning.blowBendHoles) && isHoleList(tuning.overbendHoles);
  }

  function keyLabelFor(tuning, k) {
    const shift = ((k % KEYS) + KEYS) % KEYS;
    if (shift === 0) {
      return tuning.keyLabel;
    }
    return NAME_STEPS[(tuning.keyRoot + shift) % KEYS] + (tuning.keyMinor ? 'm' : '');
  }

  function makeToken(hole, breath, kind, steps, pitch) {
    let text = (breath === 'draw' ? '-' : '') + hole;
    if (kind === 'draw-bend' || kind === 'blow-bend') {
      text += "'".repeat(steps);
    }
    if (kind === 'overbend') {
      text += '*';
    }
    return { hole, breath, kind, pitch, text, cost: COST[kind] };
  }

  function layoutFor(tuning, k) {
    const shift = ((k % KEYS) + KEYS) % KEYS;
    const blowBendHoles = new Set(tuning.blowBendHoles || []);
    const overbendHoles = new Set(tuning.overbendHoles || []);
    const holes = [];

    for (let index = 0; index < tuning.holes; index += 1) {
      const number = index + 1;
      const blow = tuning.blow[index] + shift;
      const draw = tuning.draw[index] + shift;
      const tokens = [
        makeToken(number, 'blow', 'natural', 0, blow),
        makeToken(number, 'draw', 'natural', 0, draw),
      ];
      const bend = draw > blow
        ? { kind: 'draw-bend', breath: 'draw', allowed: true, top: draw, floor: blow + 1 }
        : blow > draw
          ? { kind: 'blow-bend', breath: 'blow', allowed: blowBendHoles.has(number), top: blow, floor: draw + 1 }
          : null;
      if (bend !== null && bend.allowed) {
        for (let pitch = bend.top - 1; pitch >= bend.floor; pitch -= 1) {
          tokens.push(makeToken(number, bend.breath, bend.kind, bend.top - pitch, pitch));
        }
      }
      const over = draw > blow
        ? { breath: 'blow', pitch: draw + 1 }
        : blow > draw
          ? { breath: 'draw', pitch: blow + 1 }
          : null;
      if (over !== null && overbendHoles.has(number)) {
        tokens.push(makeToken(number, over.breath, 'overbend', 0, over.pitch));
      }
      holes.push({ hole: number, blow, draw, tokens });
    }

    const byPitch = new Map();
    holes.forEach((hole) => hole.tokens.forEach((item) => {
      if (!byPitch.has(item.pitch)) {
        byPitch.set(item.pitch, []);
      }
      byPitch.get(item.pitch).push(item);
    }));

    return { tuning: tuning.name, k: shift, key: keyLabelFor(tuning, k), holes, byPitch };
  }

  function isBetter(candidate, current, previousBreath) {
    if (candidate.cost !== current.cost) {
      return candidate.cost < current.cost;
    }
    const candidateMatches = candidate.breath === previousBreath;
    const currentMatches = current.breath === previousBreath;
    if (candidateMatches !== currentMatches) {
      return candidateMatches;
    }
    if (candidate.hole !== current.hole) {
      return candidate.hole < current.hole;
    }
    return current.breath !== 'blow';
  }

  function pick(options, previousBreath) {
    if (options === undefined) {
      return undefined;
    }
    let best = options[0];
    for (let index = 1; index < options.length; index += 1) {
      if (isBetter(options[index], best, previousBreath)) {
        best = options[index];
      }
    }
    return best;
  }

  function solve(lines, layout, shift) {
    const delta = shift * OCTAVE;
    const missing = [];
    const missingIndex = new Map();
    const counts = { overbends: 0, blowBends: 0 };
    let previousBreath = null;
    let difficulty = 0;
    let missingCount = 0;

    const solved = lines.map((line) => line.items.map((item) => {
      if (item.kind !== 'note') {
        return { kind: 'bar', text: '|', group: item.group, column: item.column };
      }
      const chosen = pick(layout.byPitch.get(item.pitch + delta), previousBreath);
      if (chosen === undefined) {
        const name = noteName(item.pitch);
        difficulty += MISSING_COST;
        missingCount += 1;
        if (missingIndex.has(name)) {
          missing[missingIndex.get(name)].count += 1;
        } else {
          missingIndex.set(name, missing.length);
          missing.push({ name, count: 1 });
        }
        return { kind: 'missing', text: `X${name}`, group: item.group, column: item.column };
      }
      previousBreath = chosen.breath;
      difficulty += chosen.cost;
      if (chosen.kind === 'overbend') {
        counts.overbends += 1;
      }
      if (chosen.kind === 'blow-bend') {
        counts.blowBends += 1;
      }
      return { kind: 'note', group: item.group, column: item.column, token: chosen, text: chosen.text };
    }));

    return { shift, difficulty, missingCount, missing, counts, items: solved };
  }

  function joinItems(items) {
    let text = '';
    items.forEach((item, index) => {
      if (index > 0) {
        text += item.group === items[index - 1].group ? ' ' : '   ';
      }
      text += item.text;
    });
    return text;
  }

  function evaluate(lines, tuning) {
    if (!isValidTuning(tuning)) {
      console.error(`[HarpShifter] evaluate: "${tuning && tuning.name}" is not a valid tuning record`);
      return [];
    }

    const variants = [];
    for (let k = 0; k < KEYS; k += 1) {
      const layout = layoutFor(tuning, k);
      let best = null;
      SHIFTS.forEach((shift) => {
        const candidate = solve(lines, layout, shift);
        if (best === null
          || candidate.missingCount < best.missingCount
          || (candidate.missingCount === best.missingCount && candidate.difficulty < best.difficulty)) {
          best = candidate;
        }
      });
      variants.push({
        tuning: tuning.name,
        key: layout.key,
        k,
        shift: best.shift,
        difficulty: best.difficulty,
        missing: best.missing,
        missingCount: best.missingCount,
        counts: best.counts,
        lines: best.items.map(joinItems),
      });
    }
    return variants;
  }

  function compareVariants(a, b) {
    return a.missingCount - b.missingCount
      || a.difficulty - b.difficulty
      || a.k - b.k;
  }

  function recommend(lines, tunings) {
    const candidates = [];
    tunings.forEach((tuning, order) => {
      evaluate(lines, tuning).forEach((variant) => candidates.push({ variant, order }));
    });
    candidates.sort((a, b) => compareVariants(a.variant, b.variant) || a.order - b.order);

    const kept = new Map();
    const rows = candidates
      .filter((entry) => {
        const count = (kept.get(entry.order) || 0) + 1;
        kept.set(entry.order, count);
        return count <= 2;
      })
      .map((entry, index) => Object.assign({ rank: index + 1 }, entry.variant));
    return rows;
  }

  function difficultyNotes(row) {
    const notes = [];
    if (row.missing.length > 0) {
      notes.push(`нет нот: ${row.missing.map((item) => `${item.name} ×${item.count}`).join(', ')}`);
    }
    if (row.counts.overbends > 0) {
      notes.push(`овербэнды: ${row.counts.overbends}`);
    }
    if (row.counts.blowBends > 0) {
      notes.push(`бенды на выдохе: ${row.counts.blowBends}`);
    }
    return notes;
  }

  function formatRowText(row) {
    const notes = difficultyNotes(row);
    const head = `№ ${row.rank} · ${row.tuning} · ${row.key} · сложность ${row.difficulty}`;
    return `${notes.length > 0 ? `${head} · ${notes.join(' · ')}` : head}\n${row.lines.join('\n')}`;
  }

  function formatTableText(rows) {
    return rows.map(formatRowText).join('\n\n');
  }

  const api = {
    layoutFor,
    keyLabelFor,
    evaluate,
    recommend,
    difficultyNotes,
    formatRowText,
    formatTableText,
  };

  root.HarpShifter = Object.assign(root.HarpShifter || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
