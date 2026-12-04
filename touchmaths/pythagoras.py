"""Pythagoras questions: a right-angled triangle with one side to find.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, find='hypotenuse', basic=True) -> a question dict (contracts.py)

find:
    hypotenuse   the two shorter sides are given: find c
    shorter      the hypotenuse and one shorter side are given: find b
basic keeps to the best-known triples (3, 4, 5 and friends); otherwise
any triple in TRIPLES, scaled triples included. Whole-number answers
only, so the board's square root always lands on a whole number.

The triangle has its right angle at the bottom left. Its sides are named
on the stage by the name step: c (the hypotenuse, tone 3 yellow), a and b
(tones 1 and 2, teal and purple); the letters keep those colours in the
formula, on the chips and on the board.

Beyond contracts.py, a question has:
    points       corners [x, y], y down, clockwise: right angle, top, right
    right_angle  0 (the corner with the right angle)
    sides        each labelled with its length or x; a given side has chip
                 (its letter) so its chip flies off the triangle
    chips        [{letter, n, d, tex}] the two lengths given
    colours      {a, b, c: colour}
    target       the letter to find; answer its length
"""
import html

from . import sketch, teach

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (280, 230)
PAD = (44, 36)            # room round the shape for its labels (short numbers)
BASIC = ((3, 4, 5), (6, 8, 10), (5, 12, 13), (8, 15, 17))
TRIPLES = BASIC + ((9, 12, 15), (7, 24, 25), (12, 16, 20), (20, 21, 29), (10, 24, 26),
                   (15, 20, 25), (9, 40, 41), (12, 35, 37))
# Side colours by role: the same hexes as stage.css tones 1, 2 and 3.
COLOURS = {'a': '#2dd4bf', 'b': '#c084fc', 'c': '#facc15'}
TONES = {'a': 1, 'b': 2, 'c': 3}
FORMULA = 'a^2 + b^2 = c^2'

# ---- Rules (do not tune) ---------------------------------------------------
FINDS = ('hypotenuse', 'shorter')


def question(rng, find='hypotenuse', basic=True):
    if find not in FINDS:
        raise ValueError('No Pythagoras question to find %r; try %s' % (find, ' or '.join(FINDS)))
    short, long_, hypotenuse = rng.choice(BASIC if basic else TRIPLES)
    upright, across = (short, long_) if rng.random() < 0.5 else (long_, short)
    # Corners: right angle (bottom left), top, right. Sides: up the left,
    # the hypotenuse down to the right, back along the bottom.
    # Sketched, not to scale (sketch.py): a 9, 40, 41 triangle would be a sliver.
    points = fit([[0, 0], [0, -1], [sketch.ratio(across, upright), 0]])
    if find == 'hypotenuse':
        names = {'s1': 'a', 's2': 'c', 's3': 'b'}
        values = {'a': upright, 'b': across, 'c': hypotenuse}
        target = 'c'
    else:
        known_leg = rng.choice(('s1', 's3'))
        names = {known_leg: 'a', 's2': 'c', ('s3' if known_leg == 's1' else 's1'): 'b'}
        values = {'a': upright if known_leg == 's1' else across,
                  'b': across if known_leg == 's1' else upright, 'c': hypotenuse}
        target = 'b'
    corners = {'s1': (0, 1), 's2': (1, 2), 's3': (2, 0)}
    sides = []
    for side_id in ('s1', 's2', 's3'):
        letter = names[side_id]
        given = letter != target
        sides.append({'id': side_id, 'a': corners[side_id][0], 'b': corners[side_id][1],
                      'length': {}, 'text': str(values[letter]) if given else 'x',
                      'pieces': [{'tex': str(values[letter]), 'family': ''} if given else {'tex': 'x', 'family': 'x1'}],
                      'given': True, 'from': None, 'chip': letter if given else None})
    chips = [{'letter': letter, 'n': values[letter], 'd': 1, 'tex': str(values[letter])}
             for letter in ('a', 'b', 'c') if letter != target]
    caption = 'Drag each length onto its letter, then find %s' % maths(coloured(target))
    return {
        'id': 'pythagoras.%s%s' % (find, '.basic' if basic else ''),
        'topic': 'pythagoras',
        'points': points,
        'right_angle': 0,
        'pad': list(PAD),
        'sides': sides,
        'chips': chips,
        'colours': dict(COLOURS),
        'target': target,
        'statement': ('<span data-tex="%s" data-tm-formula></span><br>Find the length of the side marked %s.<br>%s'
                      % (html.escape(coloured(FORMULA), quote=True), maths('x'), sketch.NOTE)),
        'answer': values[target],
        'script': [
            {'kind': 'figure'},
            {'kind': 'name', 'names': {side_id: {'name': letter, 'tone': TONES[letter]}
                                       for side_id, letter in names.items()},
             'caption': 'The hypotenuse %s is the longest side, opposite the right angle' % maths(coloured('c')),
             'ask': teach.side_asks(names, ('c',))},
            {'kind': 'drop', 'from': 'formula', 'caption': caption},
            {'kind': 'chips'},
        ],
        'board': {'kind': 'algebra', 'equation': FORMULA, 'letters': 'abc', 'colours': dict(COLOURS),
                  'positive': True},
    }


def coloured(text):
    """TeX with a, b and c in their side colours."""
    return ''.join('\\textcolor{%s}{%s}' % (COLOURS[character], character) if character in COLOURS
                   else character for character in text)


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
