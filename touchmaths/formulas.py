"""Formula questions: put the numbers into a formula, then work it out.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, key=None, setup=None) -> a question dict (below)

Set ups:
    evaluate   find the formula's subject: v = u + at, find v when
               u = 3, a = 2 and t = 5 (substitute, then work it out)
    find       find another letter: find t when v = 13, u = 3 and a = 2
               (substitute, then solve the equation that is left)

Every formula picks whole numbers that fit together, so the answer is a
whole number too.

A question:
    id          'formula.suvat.evaluate'
    topic       'formula'
    setup       'evaluate' or 'find'
    formula     the formula as text, for algebrakit's reader: 'v = u + at'
    letters     every letter in it, for the reader: 'atuv'
    name        what it is, in words: 'velocity'
    target      the letter to find
    chips       the numbers given, in the order the question states them:
                  [{letter: 'u', n: 3, d: 1, tex: '3'}]
    colours     {letter: colour}: each letter's own colour, the same in
                the question, on its chip and on the board
    statement   HTML; maths in <span data-tex="...">, letters in their
                colours; each given number carries data-tm-chip="<letter>"
                so its chip can fly out of the question, and the formula
                carries data-tm-formula
    answer      the target's value
    board_note  caption once the board is up
    script      question, drop (the formula falls and becomes the board),
                chips (contracts.py)
    board       {kind: 'algebra', equation: the formula, letters, colours}
"""
import html

# ---- Settings (editable) --------------------------------------------------
SLOWING_SHARE = 0.35   # v = u + at questions where a is negative (slowing down)
# Each formula: its text, a short name, and pick(rng) -> whole numbers for
# every letter that fit the formula. Add one by adding an entry.


def pick_suvat(rng):
    """Speeding up, or now and then slowing down (a negative): u = 20,
    a = -3, t = 4 gives v = 8, never below 0."""
    t = rng.randint(1, 10)
    if rng.random() < SLOWING_SHARE:
        a = -rng.randint(1, 4)
        u = rng.randint(-a * t, -a * t + 15)
    else:
        a, u = rng.randint(1, 6), rng.randint(0, 20)
    return {'u': u, 'a': a, 't': t, 'v': u + a * t}


def pick_perimeter(rng):
    l, w = rng.randint(2, 20), rng.randint(2, 20)
    return {'l': l, 'w': w, 'P': 2 * l + 2 * w}


def pick_area(rng):
    l, w = rng.randint(2, 15), rng.randint(2, 15)
    return {'l': l, 'w': w, 'A': l * w}


def pick_speed(rng):
    s, t = rng.randint(2, 15), rng.randint(2, 9)
    return {'s': s, 't': t, 'd': s * t}


def pick_triangle(rng):
    b, h = rng.randint(2, 14), rng.randint(2, 14)
    if (b * h) % 2:
        b += 1
    return {'b': b, 'h': h, 'A': b * h // 2}


def pick_line(rng):
    # x is never 0: finding m when x = 0 has no answer (0 times m is 0).
    m, x, c = rng.choice([-4, -3, -2, 2, 3, 4, 5]), rng.choice([n for n in range(-5, 7) if n]), rng.randint(-10, 10)
    return {'m': m, 'x': x, 'c': c, 'y': m * x + c}


def pick_perimeter_bracket(rng):
    l, w = rng.randint(2, 20), rng.randint(2, 20)
    return {'l': l, 'w': w, 'P': 2 * (l + w)}


def pick_trapezium(rng):
    a, b, h = rng.randint(2, 12), rng.randint(3, 15), rng.randint(2, 12)
    if ((a + b) * h) % 2:
        h += 1
    return {'a': a, 'b': b, 'h': h, 'A': (a + b) * h // 2}


def pick_ohm(rng):
    i, r = rng.randint(2, 12), rng.randint(2, 12)
    return {'I': i, 'R': r, 'V': i * r}


FORMULAS = {
    'suvat': {'formula': 'v = u + at', 'name': 'velocity', 'pick': pick_suvat},
    'perimeter': {'formula': 'P = 2l + 2w', 'name': 'perimeter of a rectangle', 'pick': pick_perimeter},
    'area': {'formula': 'A = lw', 'name': 'area of a rectangle', 'pick': pick_area},
    'speed': {'formula': 's = d/t', 'name': 'speed', 'pick': pick_speed},
    'triangle': {'formula': 'A = bh/2', 'name': 'area of a triangle', 'pick': pick_triangle},
    'line': {'formula': 'y = mx + c', 'name': 'a straight line', 'pick': pick_line},
    'ohm': {'formula': 'V = IR', 'name': 'voltage', 'pick': pick_ohm},
    # Brackets to expand or divide through (2026-12-04: brackets as a standard step).
    'perimeter_bracket': {'formula': 'P = 2(l + w)', 'name': 'perimeter of a rectangle',
                          'pick': pick_perimeter_bracket},
    'trapezium': {'formula': 'A = h(a + b)/2', 'name': 'area of a trapezium', 'pick': pick_trapezium},
}
BRACKET_KEYS = ('perimeter_bracket', 'trapezium')
NEGATIVE_KEYS = ('suvat', 'line')     # formulas whose numbers can be negative

# Letter colours, given out in the order a formula's letters are written
# (the subject first). Kept clear of the board's number orange.
LETTER_COLOURS = ('#58a6ff', '#3fb950', '#d2a8ff', '#f778ba', '#e3b341', '#56d4dd')

# ---- Rules (do not tune) ---------------------------------------------------
SETUPS = ('evaluate', 'find')
KEYS = tuple(FORMULAS)
PLAIN_KEYS = tuple(key for key in KEYS if key not in BRACKET_KEYS)


def question(rng, key=None, setup=None):
    key = key or rng.choice(KEYS)
    setup = setup or rng.choice(SETUPS)
    if key not in FORMULAS:
        raise ValueError('No formula %r; try one of %s' % (key, ', '.join(KEYS)))
    if setup not in SETUPS:
        raise ValueError('No formula set up %r; try one of %s' % (setup, ', '.join(SETUPS)))
    entry = FORMULAS[key]
    formula = entry['formula']
    values = entry['pick'](rng)
    subject = formula.split('=')[0].strip()
    others = [letter for letter in letters_in(formula, order=True) if letter != subject]
    target = subject if setup == 'evaluate' else rng.choice(others)
    given = ([letter for letter in others if letter != target] if setup == 'evaluate'
             else [subject] + [letter for letter in others if letter != target])
    chips = [{'letter': letter, 'n': values[letter], 'd': 1, 'tex': str(values[letter])} for letter in given]
    colours = {letter: LETTER_COLOURS[index % len(LETTER_COLOURS)]
               for index, letter in enumerate(letters_in(formula, order=True))}
    board_note = 'Drag each number onto its letter, then find %s' % maths(coloured(target, colours))
    return {
        'id': 'formula.%s.%s' % (key, setup),
        'topic': 'formula',
        'setup': setup,
        'formula': formula,
        'letters': ''.join(sorted(set(letters_in(formula)))),
        'name': entry['name'],
        'target': target,
        'chips': chips,
        'colours': colours,
        'statement': statement(formula, target, chips, colours),
        'answer': values[target],
        'board_note': board_note,
        'script': [{'kind': 'question'},
                   {'kind': 'drop', 'from': 'formula', 'caption': board_note},
                   {'kind': 'chips'}],
        'board': {'kind': 'algebra', 'equation': formula,
                  'letters': ''.join(sorted(set(letters_in(formula)))), 'colours': colours},
    }


def letters_in(formula, order=False):
    """The letters of a formula, in the order they are written when order
    is true (the subject first)."""
    seen = []
    for character in formula:
        if character.isalpha() and character not in seen:
            seen.append(character)
    return seen if order else sorted(seen)


def statement(formula, target, chips, colours):
    def given_one(chip):
        return maths('%s = %s' % (coloured(chip['letter'], colours), chip['tex']), chip=chip['letter'])
    shown = ', '.join(given_one(chip) for chip in chips[:-1])
    last = given_one(chips[-1])
    given = '%s and %s' % (shown, last) if shown else last
    # Display style, as the board draws it: the formula keeps its shape as it
    # flies onto the board (stage.js arrive).
    return ('<span data-tex="%s" data-tm-formula></span><br>Find %s when %s.'
            % (html.escape('\\displaystyle ' + tex_of(formula, colours), quote=True),
               maths(coloured(target, colours)), given))


def coloured(text, colours):
    """TeX with every letter that has a colour drawn in it."""
    return ''.join('\\textcolor{%s}{%s}' % (colours[character], character) if character in colours
                   else character for character in text)


def tex_of(formula, colours=None):
    """The formula as TeX, letters in their colours: d/t as a fraction."""
    colours = colours or {}
    left, right = [part.strip() for part in formula.split('=')]
    if '/' in right:
        top, bottom = right.split('/')
        right = '\\frac{%s}{%s}' % (coloured(top.strip(), colours), coloured(bottom.strip(), colours))
    else:
        right = coloured(right, colours)
    return '%s = %s' % (coloured(left, colours), right)


def maths(source, chip=None):
    extra = ' data-tm-chip="%s"' % chip if chip else ''
    return '<span data-tex="%s"%s></span>' % (html.escape(str(source), quote=True), extra)
