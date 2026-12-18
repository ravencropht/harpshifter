(function (root) {
  'use strict';

  const data = {
  "tunings": [
    {
      "name": "harmonic-minor",
      "keyLabel": "Dm",
      "keyRoot": 2,
      "keyMinor": true,
      "holes": 10,
      "blow": [
        62,
        65,
        69,
        74,
        77,
        81,
        86,
        89,
        93,
        98
      ],
      "draw": [
        64,
        69,
        73,
        76,
        79,
        82,
        85,
        88,
        91,
        94
      ],
      "blowBendHoles": [
        9,
        10
      ],
      "overbendHoles": []
    },
    {
      "name": "melody-maker",
      "keyLabel": "C",
      "keyRoot": 0,
      "keyMinor": false,
      "holes": 10,
      "blow": [
        53,
        57,
        62,
        65,
        69,
        72,
        76,
        81,
        84,
        89
      ],
      "draw": [
        55,
        60,
        64,
        67,
        71,
        74,
        77,
        79,
        83,
        86
      ],
      "blowBendHoles": [],
      "overbendHoles": []
    },
    {
      "name": "natural-minor",
      "keyLabel": "Am",
      "keyRoot": 9,
      "keyMinor": true,
      "holes": 10,
      "blow": [
        62,
        65,
        69,
        74,
        77,
        81,
        86,
        89,
        93,
        98
      ],
      "draw": [
        64,
        69,
        72,
        76,
        79,
        83,
        84,
        88,
        91,
        95
      ],
      "blowBendHoles": [
        9,
        10
      ],
      "overbendHoles": []
    },
    {
      "name": "paddy-richter",
      "keyLabel": "C",
      "keyRoot": 0,
      "keyMinor": false,
      "holes": 10,
      "blow": [
        60,
        64,
        69,
        72,
        76,
        79,
        84,
        88,
        91,
        96
      ],
      "draw": [
        62,
        67,
        71,
        74,
        77,
        81,
        83,
        86,
        89,
        93
      ],
      "blowBendHoles": [
        8,
        9,
        10
      ],
      "overbendHoles": [
        4,
        5,
        6
      ]
    },
    {
      "name": "richter",
      "keyLabel": "C",
      "keyRoot": 0,
      "keyMinor": false,
      "holes": 10,
      "blow": [
        60,
        64,
        67,
        72,
        76,
        79,
        84,
        88,
        91,
        96
      ],
      "draw": [
        62,
        67,
        71,
        74,
        77,
        81,
        83,
        86,
        89,
        93
      ],
      "blowBendHoles": [
        8,
        9,
        10
      ],
      "overbendHoles": [
        4,
        5,
        6
      ]
    }
  ],
  "exampleText": "# ноты без знака перед числом или со знаком + должны читаться как выдох.\n# ноты со знаком - перед числом должны читаться как вдох.\n# ноты cо знаком * после числа исполняются с нажатием кнопки и повышают ноту на пол тона.\n\n-3 -7 -7 7 7 7 -7 7 7 -6 -6\n3 7 7 -6 -6 -6 7 -6 -6 6 6\n+3* -6 -6 +6\n-5 -3 +6 +6 -5\n+5 -4 -5 -6 +6 +6 -7\n"
};

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = data;
  }
  root.HarpShifterData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
