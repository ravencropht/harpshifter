(function (root) {
  'use strict';

  const hs = typeof module !== 'undefined' && typeof module.exports === 'object'
    ? Object.assign({}, require('./parser.js'), require('./engine.js'))
    : root.HarpShifter;
  const { parseChromaticTab, noteName, recommend, difficultyNotes, formatRowText, formatTableText } = hs;

  const HINT_EMPTY = 'Вставьте табы';
  const MESSAGE_FAILURE = 'Что-то пошло не так';
  const LABEL_COPY = 'Копировать';
  const LABEL_COPIED = 'Скопировано';
  const LABEL_COPY_FAILED = 'Не удалось скопировать';

  function formatError(error) {
    return `Строка ${error.line}, позиция ${error.column}: «${error.text}»`;
  }

  function joinNames(items) {
    let text = '';
    items.forEach((item, index) => {
      if (index > 0) {
        text += item.group === items[index - 1].group ? ' ' : '   ';
      }
      text += item.kind === 'bar' ? '|' : noteName(item.pitch);
    });
    return text;
  }

  function describeInput(lines) {
    return lines.map((line) => `${line.number}: ${joinNames(line.items)}`).join('\n');
  }

  function convertText(text, tunings) {
    const parsed = parseChromaticTab(text);
    if (parsed.errors.length > 0) {
      return {
        message: null,
        messageIsError: false,
        errors: parsed.errors.map(formatError),
        parsedText: describeInput(parsed.lines),
        rows: [],
      };
    }
    if (parsed.lines.length === 0) {
      return { message: HINT_EMPTY, messageIsError: false, errors: [], parsedText: '', rows: [] };
    }
    return {
      message: null,
      messageIsError: false,
      errors: [],
      parsedText: describeInput(parsed.lines),
      rows: recommend(parsed.lines, tunings),
    };
  }

  function element(document, tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function cell(document, className, children) {
    const td = element(document, 'td', className);
    td.append(...children);
    return td;
  }

  function buildRow(document, row, copy) {
    const tr = document.createElement('tr');
    const score = [element(document, 'span', 'score', String(row.difficulty))];
    const notes = difficultyNotes(row);
    if (notes.length > 0) {
      const list = element(document, 'ul');
      notes.forEach((note) => list.appendChild(element(document, 'li', null, note)));
      score.push(list);
    }
    const button = element(document, 'button', 'copy-row', LABEL_COPY);
    button.type = 'button';
    button.addEventListener('click', () => copy(button, formatRowText(row)));
    [
      cell(document, 'rank', [String(row.rank)]),
      cell(document, 'tuning', [row.tuning]),
      cell(document, 'key', [row.key]),
      cell(document, 'difficulty', score),
      cell(document, 'tabs', [element(document, 'div', 'tab-text', row.lines.join('\n')), button]),
    ].forEach((td) => tr.appendChild(td));
    return tr;
  }

  function copyWithField(document, text) {
    const field = element(document, 'textarea', 'copy-field');
    field.value = text;
    field.setAttribute('readonly', '');
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(field);
    return copied;
  }

  function copyText(document, text) {
    return new Promise((resolve) => {
      let settled = false;
      const settle = (ok) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(ok);
        }
      };
      const fallback = () => settle(copyWithField(document, text));
      const timer = setTimeout(fallback, 1000);
      const clipboard = root.navigator ? root.navigator.clipboard : null;
      if (clipboard && typeof clipboard.writeText === 'function') {
        clipboard.writeText(text).then(() => settle(true), fallback);
      } else {
        fallback();
      }
    });
  }

  function render(document, view) {
    const message = document.getElementById('message');
    const errors = document.getElementById('errors');
    const parsedBlock = document.getElementById('parsed-block');

    message.hidden = view.message === null;
    message.textContent = view.message === null ? '' : view.message;
    message.classList.toggle('error', view.messageIsError);

    errors.replaceChildren(...view.errors.map((text) => element(document, 'li', null, text)));
    errors.hidden = view.errors.length === 0;

    document.getElementById('parsed').textContent = view.parsedText;
    parsedBlock.hidden = view.parsedText === '';

    document.getElementById('result-box').hidden = view.rows.length === 0;
    return view.rows;
  }

  function init(document) {
    const tabs = document.getElementById('tabs');
    const file = document.getElementById('file');
    const copyTable = document.getElementById('copy-table');
    const tableBody = document.getElementById('result').tBodies[0];
    const data = root.HarpShifterData || null;
    let rows = [];

    const showFailure = (error) => {
      console.error('[HarpShifter] unexpected failure', error);
      render(document, {
        message: MESSAGE_FAILURE,
        messageIsError: true,
        errors: [],
        parsedText: '',
        rows: [],
      });
    };

    const copy = (button, text) => {
      copyText(document, text).then((ok) => {
        button.textContent = ok ? LABEL_COPIED : LABEL_COPY_FAILED;
        button.classList.toggle('failed', !ok);
        setTimeout(() => {
          button.textContent = LABEL_COPY;
        }, 2000);
      });
    };

    const convert = () => {
      rows = [];
      tableBody.replaceChildren();
      try {
        if (data === null) {
          throw new Error('tuning data is missing, run python3 build.py');
        }
        rows = render(document, convertText(tabs.value, data.tunings));
        tableBody.replaceChildren(...rows.map((row) => buildRow(document, row, copy)));
      } catch (error) {
        showFailure(error);
      }
    };

    document.getElementById('convert').addEventListener('click', convert);

    document.getElementById('example').addEventListener('click', () => {
      if (data === null) {
        showFailure(new Error('tuning data is missing, run python3 build.py'));
        return;
      }
      tabs.value = data.exampleText;
    });

    document.getElementById('choose-file').addEventListener('click', () => file.click());

    file.addEventListener('change', () => {
      const chosen = file.files && file.files[0];
      if (!chosen) {
        return;
      }
      const reader = new root.FileReader();
      reader.onload = () => {
        tabs.value = String(reader.result);
      };
      reader.onerror = () => showFailure(reader.error);
      reader.readAsText(chosen, 'utf-8');
      file.value = '';
    });

    copyTable.addEventListener('click', () => copy(copyTable, formatTableText(rows)));

    return { convert };
  }

  const api = { convertText, describeInput, init };

  root.HarpShifter = Object.assign(root.HarpShifter || {}, api);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof document !== 'undefined') {
    init(document);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
