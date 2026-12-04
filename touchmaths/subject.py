"""Changing the subject: a formula, a letter to get on its own.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind) -> a question dict (contracts.py shape)

Kinds, easiest first (the set's levels in sets.py):
    steps       one or two steps: v = u + at for t, P = 2l + 2w for l
    fractions   fractions and brackets: A = bh/2 for h, k = 2(h + 3) for h
    twice       the subject twice: gather it, factorise it out, divide by
                the bracket (ax + b = cx + d, xy = x + 4)
    bottom      the subject in a bottom: multiply it out first
                (y = (x + a)/(x + b), y = 4/(x - 1))
    root        a square root answer: A = pi r^2 for r, c^2 = a^2 + b^2 for a
    inside      the subject inside a root: get the root alone, square both
                sides (T = 2 pi sqrt(l/g) for l, v = sqrt(u^2 + 2as) for s)

The board is a subject board (algebrakit): solved once the subject stands
alone and the other side is free of it, simplified. There is no number to
put back, so no check step. pi is the board letter Q, named \\pi (a
constant, as in shapes.py). Root levels are lengths (positive): a square
root has one answer.

A question:
    id          'subject.root'
    topic       'subject'
    kind        one of KINDS
    target      the subject
    formula     the formula as text, for algebrakit's reader
    statement   HTML: 'Make r the subject of' and the formula (data-tm-formula)
    answer      None (the board judges it)
    script      question, drop (the formula becomes the board)
    board       {kind: 'algebra', equation, letters, subject, colours,
                 positive (root levels), names (pi)}
"""
import html

# ---- Settings (editable) --------------------------------------------------
# (formula as text, as TeX, the subject). Add a formula by adding a line;
# tests/smoke_subject.py and play_boards.js check every one solves.
FORMULAS = {
    'steps': [
        ('v = u + at', 'v = u + at', 't'),
        ('v = u + at', 'v = u + at', 'u'),
        ('y = mx + c', 'y = mx + c', 'x'),
        ('P = 2l + 2w', 'P = 2l + 2w', 'l'),
        ('V = IR', 'V = IR', 'R'),
        ('d = st', 'd = st', 't'),
        ('T = 5n + 2', 'T = 5n + 2', 'n'),
        ('C = 2r + 5', 'C = 2r + 5', 'r'),
    ],
    'fractions': [
        ('A = bh/2', 'A = \\frac{bh}{2}', 'h'),
        ('s = d/t', 's = \\frac{d}{t}', 'd'),
        ('M = (a + b)/2', 'M = \\frac{a + b}{2}', 'a'),
        ('k = 2(h + 3)', 'k = 2(h + 3)', 'h'),
        ('P = 2(l + w)', 'P = 2(l + w)', 'w'),
        ('y = (x - 4)/3', 'y = \\frac{x - 4}{3}', 'x'),
    ],
    'twice': [
        ('ax + b = cx + d', 'ax + b = cx + d', 'x'),
        ('xy = x + 4', 'xy = x + 4', 'x'),
        ('ab + c = ad', 'ab + c = ad', 'a'),
        ('a(x + 2) = bx', 'a(x + 2) = bx', 'x'),
    ],
    'bottom': [
        ('y = (x + a)/(x + b)', 'y = \\frac{x + a}{x + b}', 'x'),
        ('y = (2x + 1)/(x - 3)', 'y = \\frac{2x + 1}{x - 3}', 'x'),
        ('y = 4/(x - 1)', 'y = \\frac{4}{x - 1}', 'x'),
        ('s = d/t', 's = \\frac{d}{t}', 't'),
    ],
    'root': [
        ('A = Qr^2', 'A = \\pi r^2', 'r'),
        ('E = mv^2/2', 'E = \\frac{mv^2}{2}', 'v'),
        ('c^2 = a^2 + b^2', 'c^2 = a^2 + b^2', 'a'),
        ('V = Qr^2h', 'V = \\pi r^2 h', 'r'),
        ('A = 4Qr^2', 'A = 4\\pi r^2', 'r'),
    ],
    'inside': [
        ('T = 2Q√(l/g)', 'T = 2\\pi\\sqrt{\\frac{l}{g}}', 'l'),
        ('T = 2Q√(l/g)', 'T = 2\\pi\\sqrt{\\frac{l}{g}}', 'g'),
        ('v = √(u^2 + 2as)', 'v = \\sqrt{u^2 + 2as}', 's'),
        ('r = √(A/Q)', 'r = \\sqrt{\\frac{A}{\\pi}}', 'A'),
        ('v = √(2gh)', 'v = \\sqrt{2gh}', 'h'),
    ],
}
SUBJECT_COLOUR = '#58a6ff'        # the subject: algebrakit's --ak-letter, as x
OTHER_COLOURS = ('#3fb950', '#d2a8ff', '#f778ba', '#e3b341', '#56d4dd', '#a5d6ff')
PI_COLOUR = '#f0883e'             # pi is a number: the number orange

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = tuple(FORMULAS)
LENGTHS = ('root', 'inside')      # boards that may square root (one answer)
PI = 'Q'
PI_NAME = {PI: {'tex': '\\pi', 'text': 'π', 'constant': True}}
CAPTIONS = {
    'steps': 'Get {s} on its own: undo what is done to it, last first',
    'fractions': 'Clear the fraction or the bracket, then get {s} on its own',
    'twice': 'Gather the {s} terms on one side, then take {s} out as a factor',
    'bottom': 'Multiply both sides by the bottom first',
    'root': 'Get {s}² on its own, then square root both sides',
    'inside': 'Get the root on its own, then square both sides',
}


def question(rng, kind):
    if kind not in FORMULAS:
        raise ValueError('No subject kind %r; try one of %s' % (kind, ', '.join(KINDS)))
    text, tex, subject = rng.choice(FORMULAS[kind])
    return built(kind, text, tex, subject)


def built(kind, text, tex, subject):
    letters = letters_in(text)
    colours = {subject: SUBJECT_COLOUR}
    others = [letter for letter in letters_in(text, order=True) if letter not in (subject, PI)]
    for index, letter in enumerate(others):
        colours[letter] = OTHER_COLOURS[index % len(OTHER_COLOURS)]
    if PI in letters:
        colours[PI] = PI_COLOUR
    board = {'kind': 'algebra', 'equation': text, 'letters': ''.join(sorted(letters)), 'subject': subject,
             'colours': colours}
    if kind in LENGTHS:
        board['positive'] = True
    if PI in letters:
        board['names'], board['values'] = dict(PI_NAME), {}
    shown = maths(coloured(subject, colours))
    return {
        'id': 'subject.%s' % kind,
        'topic': 'subject',
        'kind': kind,
        'target': subject,
        'formula': text,
        'colours': colours,
        'statement': ('Make %s the subject of<br><span data-tex="%s" data-tm-formula></span>'
                      % (shown, html.escape('\\displaystyle ' + coloured(tex, colours), quote=True))),
        'answer': None,
        'script': [{'kind': 'question'},
                   {'kind': 'drop', 'from': 'formula', 'caption': CAPTIONS[kind].format(s=subject)}],
        'board': board,
    }


def letters_in(text, order=False):
    seen = []
    for character in text:
        if character.isalpha() and character not in seen:
            seen.append(character)
    return seen if order else sorted(seen)


def coloured(tex, colours):
    """TeX with each letter in its colour; commands copied whole (\\pi takes Q's)."""
    out, at = [], 0
    while at < len(tex):
        if tex[at] == '\\':
            end = at + 1
            while end < len(tex) and tex[end].isalpha():
                end += 1
            command = tex[at:end]
            if command == '\\pi' and PI in colours:
                command = '\\textcolor{%s}{\\pi}' % colours[PI]
            out.append(command)
            at = end
            continue
        character = tex[at]
        out.append('\\textcolor{%s}{%s}' % (colours[character], character) if character in colours else character)
        at += 1
    return ''.join(out)


def maths(tex):
    return '<span data-tex="%s"></span>' % html.escape(tex, quote=True)
