#!/usr/bin/env python3
import json
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
TUNINGS_DIR = 'tunings'
OUTPUT_FILE = 'src/data.js'
EXAMPLE_FILE = 'examples/chromatic-example-tabs.txt'

FIELDS = ('name', 'key', 'holes', 'blow', 'draw', 'blow_bend_holes', 'overbend_holes')
NAME_PATTERN = re.compile(r'^[a-z0-9-]+$')
KEY_PATTERN = re.compile(r'^([A-G])([#b]?)(m?)$')
NOTE_PATTERN = re.compile(r'^([A-G])([#b]?)(-?\d+)$')
BASE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def sign_step(sign):
    return 1 if sign == '#' else -1 if sign == 'b' else 0


def note_number(text):
    match = NOTE_PATTERN.match(text) if isinstance(text, str) else None
    if match is None:
        return None
    letter, sign, octave = match.groups()
    return 12 * (int(octave) + 1) + BASE[letter] + sign_step(sign)


def is_count(value):
    return isinstance(value, int) and not isinstance(value, bool) and value >= 1


def load_tuning(path):
    try:
        raw = path.read_bytes().decode('utf-8-sig')
    except (OSError, UnicodeDecodeError) as error:
        return None, [(1, f'cannot read the file: {error}')]

    problems = []
    raw_lines = raw.splitlines()

    def report(field, message):
        line = 1
        for number, text in enumerate(raw_lines, 1):
            if re.match(rf'^{re.escape(field)}\s*:', text):
                line = number
                break
        problems.append((line, message))

    try:
        data = yaml.safe_load(raw)
    except yaml.YAMLError as error:
        mark = getattr(error, 'problem_mark', None)
        line = mark.line + 1 if mark is not None else 1
        return None, [(line, getattr(error, 'problem', None) or str(error))]

    if not isinstance(data, dict):
        return None, [(1, 'the file must hold one field per line')]

    for field in FIELDS:
        if field not in data:
            report(field, f'missing field "{field}"')
    if problems:
        return None, problems

    name = data['name']
    if not isinstance(name, str) or name != path.stem:
        report('name', f'name must be "{path.stem}", the file name without .yaml')
    elif not NAME_PATTERN.match(name):
        report('name', 'name must use lower-case letters, digits and hyphens only')

    key = data['key']
    key_match = KEY_PATTERN.match(key) if isinstance(key, str) else None
    if key_match is None:
        report('key', 'key must be a note name like C, Eb or Am')

    holes = data['holes']
    if not is_count(holes):
        report('holes', 'holes must be a whole number from 1 up')

    rows = {}
    for field in ('blow', 'draw'):
        row = data[field]
        if not isinstance(row, list):
            report(field, f'{field} must be a list of note names')
            continue
        numbers = []
        for index, item in enumerate(row, 1):
            number = note_number(item)
            if number is None:
                report(field, f'{field}: entry {index} {item!r} is not a note name like C4, Eb5 or F#3')
            numbers.append(number)
        if is_count(holes) and len(row) != holes:
            report(field, f'{field} has {len(row)} entries, expected {holes}')
        rows[field] = numbers

    lists = {}
    for field, target in (('blow_bend_holes', 'blowBendHoles'), ('overbend_holes', 'overbendHoles')):
        value = data[field]
        valid = isinstance(value, list) and all(
            is_count(hole) and (not is_count(holes) or hole <= holes) for hole in value
        )
        if valid:
            lists[target] = list(value)
        else:
            limit = holes if is_count(holes) else 'holes'
            report(field, f'{field} must be a list of whole numbers from 1 to {limit}')

    if problems:
        return None, problems

    letter, sign, minor = key_match.groups()
    record = {
        'name': name,
        'keyLabel': key,
        'keyRoot': (BASE[letter] + sign_step(sign)) % 12,
        'keyMinor': minor == 'm',
        'holes': holes,
        'blow': rows['blow'],
        'draw': rows['draw'],
    }
    record.update(lists)
    return record, []


def render_script(data):
    body = json.dumps(data, ensure_ascii=False, indent=2)
    for char in ('\u2028', '\u2029'):
        body = body.replace(char, f'\\u{ord(char):04x}')
    return (
        '(function (root) {\n'
        "  'use strict';\n\n"
        f'  const data = {body};\n\n'
        "  if (typeof module !== 'undefined' && module.exports) {\n"
        '    module.exports = data;\n'
        '  }\n'
        '  root.HarpShifterData = data;\n'
        "})(typeof globalThis !== 'undefined' ? globalThis : this);\n"
    )


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    shown_dir = Path(argv[0]).as_posix() if len(argv) > 0 else TUNINGS_DIR
    tunings_dir = Path(argv[0]) if len(argv) > 0 else ROOT / TUNINGS_DIR
    output = Path(argv[1]) if len(argv) > 1 else ROOT / OUTPUT_FILE

    problems = []
    tunings = []
    if tunings_dir.is_dir():
        for path in sorted(tunings_dir.glob('*.yaml'), key=lambda item: item.name):
            record, file_problems = load_tuning(path)
            label = f'{shown_dir}/{path.name}'
            problems.extend(f'{label}:{line}: {message}' for line, message in file_problems)
            if record is not None:
                tunings.append(record)
    else:
        problems.append(f'{shown_dir}: directory not found')

    try:
        with open(ROOT / EXAMPLE_FILE, encoding='utf-8', newline='') as handle:
            example_text = handle.read()
    except (OSError, UnicodeDecodeError) as error:
        example_text = ''
        problems.append(f'{EXAMPLE_FILE}: cannot read the file: {error}')

    script = render_script({'tunings': tunings, 'exampleText': example_text})
    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, 'w', encoding='utf-8', newline='\n') as handle:
        handle.write(script)

    for problem in problems:
        print(problem)
    shown_output = output.relative_to(Path.cwd()).as_posix() if output.is_relative_to(Path.cwd()) else output
    print(f'written {len(tunings)} tunings to {shown_output}')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
