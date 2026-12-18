(function (root) {
  'use strict';

  const NOTE_PATTERN = /^([+-]?)(\d+)(\*)?$/;
  const SKIP_PATTERN = /^\s*(#.*)?$/;
  const TOKEN_PATTERN = /\S+/g;
  const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const CHROMATIC = [
    [60, 62], [64, 65], [67, 69],
    [72, 71], [72, 74], [76, 77],
    [79, 81], [84, 83], [84, 86],
    [88, 89], [91, 93], [96, 95],
  ];

  function normalize(text) {
    return String(text == null ? '' : text)
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .replace(/\u2212/g, '-')
      .replace(/\u2019/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u00A0/g, ' ');
  }

  function chromaticPitch(hole, breath, slide) {
    const reeds = CHROMATIC[hole - 1];
    if (reeds === undefined) {
      return null;
    }
    const pitch = breath === 'blow' ? reeds[0] : reeds[1];
    return slide ? pitch + 1 : pitch;
  }

  function noteName(pitch) {
    const octave = Math.floor(pitch / 12) - 1;
    const step = ((pitch % 12) + 12) % 12;
    return NAMES[step] + octave;
  }

  function parseNote(text, column, group) {
    const match = NOTE_PATTERN.exec(text);
    if (match === null) {
      return null;
    }
    const hole = Number(match[2]);
    const breath = match[1] === '-' ? 'draw' : 'blow';
    const slide = match[3] === '*';
    const pitch = chromaticPitch(hole, breath, slide);
    if (pitch === null) {
      return null;
    }
    return {
      kind: 'note',
      hole,
      breath,
      slide,
      pitch,
      text,
      column,
      group,
    };
  }

  function parseChromaticTab(text) {
    const source = normalize(text).split('\n');
    const lines = [];
    const errors = [];
    let noteCount = 0;

    source.forEach((rawLine, index) => {
      if (SKIP_PATTERN.test(rawLine)) {
        return;
      }
      const number = index + 1;
      const items = [];
      let group = -1;
      let previousEnd = null;
      TOKEN_PATTERN.lastIndex = 0;
      for (let match = TOKEN_PATTERN.exec(rawLine); match !== null; match = TOKEN_PATTERN.exec(rawLine)) {
        const gap = rawLine.slice(previousEnd === null ? 0 : previousEnd, match.index);
        if (previousEnd === null || gap.includes('\t') || gap.length >= 2) {
          group += 1;
        }
        const column = match.index + 1;
        let offset = 0;
        const parts = match[0].split('|');
        parts.forEach((part, partIndex) => {
          if (partIndex > 0) {
            items.push({ kind: 'bar', column: column + offset, group });
            offset += 1;
          }
          if (part !== '') {
            const note = parseNote(part, column + offset, group);
            if (note === null) {
              errors.push({ line: number, column: column + offset, text: part });
            } else {
              items.push(note);
              noteCount += 1;
            }
          }
          offset += part.length;
        });
        previousEnd = match.index + match[0].length;
      }
      if (items.length > 0) {
        lines.push({ number, items });
      }
    });

    if (errors.length > 0) {
      console.warn(`[HarpShifter] parseChromaticTab: ${errors.length} errors in the input`);
    }

    return { lines, errors, noteCount };
  }

  const api = { parseChromaticTab, noteName };

  root.HarpShifter = Object.assign(root.HarpShifter || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
