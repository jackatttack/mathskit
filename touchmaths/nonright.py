"""Triangles without a right angle: the cosine rule, and the area as
1/2 ab sin C.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind='cosine60') -> a question dict (contracts.py)

kinds:
    cosine60     two sides and the 60° angle between them: find the third
                 (c² = a² + b² - 2ab cos 60°, cos 60° = 1/2)
    cosine120    the same with 120° (cos 120° = -1/2: the minus becomes a plus)
    area         two sides and the angle between them (30° or 150°, sin = 1/2
                 for both): find the area
    area_side    the area, one side and the angle: find the other side

Only angles whose cos or sin is a simple fraction, and sides that make the
answer whole (see WHOLE), so the board ends on a whole number. The sine
rule needs decimals almost always, so it waits for numberkit.

On the board the cos or sin is a named letter (z or s) drawn as cos C
until the student drags the angle on as a chip (C = 60°, named.py); it is
then cos 60° and worth its value: a tap turns it into 1/2 (algebrakit's
valueMove), as in trig.py.

Beyond contracts.py, a question has:
    points       corners [x, y], y down, clockwise: the angle C, the top, the right
    angles       one: the angle given, at corner 0
    sides        s1 (C to the top) is b, s2 (opposite C) is c, s3 (along the
                 bottom) is a; given ones carry their chip letter
    chips        [{letter, n, d, tex}] the values given, then the angle
                 (named.angle_chip: C = 60°)
    colours      {a, b, c, A, and the named letter: colour}
    target       the letter to find; answer its value
"""
import html
import math

from . import named

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (280, 200)
PAD = (56, 50)                # room round the shape for labels and the angle
LONGEST_COSINE_SIDE = 24      # a and b no longer than this (the board's numbers stay friendly)
AREA_SIDES = range(2, 17)     # a and b for area questions (a times b a multiple of 4)
LONGEST_RATIO = 3             # neither side more than 3 times the other: no slivers
UNIT = 'cm'
# Side colours by name: the same hexes as stage.css tones 1, 2 and 3, and an area colour.
COLOURS = {'a': '#2dd4bf', 'b': '#c084fc', 'c': '#facc15', 'A': '#3fb950'}
TONES = {'a': 1, 'b': 2, 'c': 3}
NAMED_COLOUR = '#f0883e'      # cos 60°, sin 30° on the board (as trig's ratios)
ANGLE_TEX, ANGLE_TEXT = 'C', 'C'   # the angle's name in the rules: cos C, ½ab sin C

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('cosine60', 'cosine120', 'area', 'area_side')
# angle: (the function, its value as (n, d)); every one exact.
EXACT = {60: ('cos', (1, 2)), 120: ('cos', (-1, 2)), 30: ('sin', (1, 2)), 150: ('sin', (1, 2))}
COSINE_FORMULA = 'c^2 = a^2 + b^2 - 2abz'      # z: cos C, named on the board
AREA_FORMULA = 'A = abs/2'                     # s: sin C


def whole_triangles(degrees):
    """(a, b, c) with a < b, the angle between a and b of degrees, and c whole."""
    sign = -1 if degrees == 60 else 1         # cos 60 = 1/2, cos 120 = -1/2
    found = []
    for a in range(2, LONGEST_COSINE_SIDE + 1):
        for b in range(a + 1, LONGEST_COSINE_SIDE + 1):
            square = a * a + b * b + sign * a * b
            c = math.isqrt(square)
            if c * c == square and b <= a * LONGEST_RATIO:
                found.append((a, b, c))
    return found


WHOLE = {60: whole_triangles(60), 120: whole_triangles(120)}


def question(rng, kind='cosine60'):
    if kind not in KINDS:
        raise ValueError('No question kind %r; try one of %s' % (kind, ', '.join(KINDS)))
    if kind.startswith('cosine'):
        return cosine_question(rng, int(kind[len('cosine'):]))
    return area_question(rng, find_side=(kind == 'area_side'))


# ---- The cosine rule ---------------------------------------------------------

def cosine_question(rng, degrees):
    a, b, c = rng.choice(WHOLE[degrees])
    if rng.random() < 0.5:
        a, b = b, a                           # either side along the bottom
    function, value = EXACT[degrees]
    given = named_tex(function, degrees)
    waiting = named.waiting(function, ANGLE_TEX, ANGLE_TEXT)
    colours = dict(COLOURS, z=NAMED_COLOUR)
    sides = make_sides({'b': (str(b), 'b'), 'c': ('x', None), 'a': (str(a), 'a')})
    formula = 'c^2 = a^2 + b^2 - 2ab%s' % waiting['tex']
    caption = ('Drag each length onto its letter and %s onto %s, then tap %s'
               % (maths('%d^{\\circ}' % degrees), maths(ANGLE_TEX), maths(given)))
    return {
        'id': 'nonright.cosine%d' % degrees,
        'topic': 'cosine',
        'points': triangle(a, b, degrees),
        'pad': list(PAD),
        'angles': [angle(degrees)],
        'sides': sides,
        'chips': [chip('a', a), chip('b', b), named.angle_chip('z', function, degrees, value, ANGLE_TEX, ANGLE_TEXT)],
        'colours': colours,
        'target': 'c',
        'statement': ('<span data-tex="%s" data-tm-formula></span><br>Find the length of the side marked %s.'
                      % (html.escape('\\displaystyle ' + coloured(formula, colours), quote=True), maths('x'))),
        'answer': c,
        'script': [
            {'kind': 'figure'},
            {'kind': 'name', 'names': names('a', 'b', 'c'),
             'caption': '%s is across from the %d° angle; %s and %s are either side of it'
                        % (toned('c'), degrees, toned('a'), toned('b'))},
            {'kind': 'drop', 'from': 'formula', 'caption': caption},
            {'kind': 'chips'},
        ],
        'board': {'kind': 'algebra', 'equation': COSINE_FORMULA, 'letters': 'abcz', 'colours': colours,
                  'positive': True,
                  'names': {'z': waiting}, 'values': {}},
    }


# ---- The area: 1/2 ab sin C --------------------------------------------------

def area_question(rng, find_side):
    degrees = rng.choice((30, 150))
    while True:
        a, b = rng.choice(AREA_SIDES), rng.choice(AREA_SIDES)
        if a != b and (a * b) % 4 == 0 and max(a, b) <= min(a, b) * LONGEST_RATIO:
            break
    area = a * b // 4                         # 1/2 ab sin C, sin C = 1/2
    function, value = EXACT[degrees]
    given = named_tex(function, degrees)
    waiting = named.waiting(function, ANGLE_TEX, ANGLE_TEXT)
    angle_chip = named.angle_chip('s', function, degrees, value, ANGLE_TEX, ANGLE_TEXT)
    colours = dict(COLOURS, s=NAMED_COLOUR)
    formula = 'A = \\frac{1}{2}ab%s' % waiting['tex']
    if find_side:
        sides = make_sides({'b': ('x', None), 'c': ('', None), 'a': (str(a), 'a')})
        chips = [chip('A', area), chip('a', a), angle_chip]
        ask = ('The area is %s %s². Find the length of the side marked %s.'
               % (maths(area, chip='A'), UNIT, maths('x')))
        target, answer, word = 'b', b, 'Drag the area and the length onto their letters and %s onto %s, then tap %s'
        named_ones = names('a', 'b')
    else:
        sides = make_sides({'b': (str(b), 'b'), 'c': ('', None), 'a': (str(a), 'a')})
        chips = [chip('a', a), chip('b', b), angle_chip]
        ask = 'Find the area of the triangle.'
        target, answer, word = 'A', area, 'Drag each length onto its letter and %s onto %s, then tap %s'
        named_ones = names('a', 'b')
    return {
        'id': 'nonright.%s%d' % ('area_side' if find_side else 'area', degrees),
        'topic': 'area',
        'points': triangle(a, b, degrees),
        'pad': list(PAD),
        'angles': [angle(degrees)],
        'sides': sides,
        'chips': chips,
        'colours': colours,
        'target': target,
        'statement': ('<span data-tex="%s" data-tm-formula></span><br>%s'
                      % (html.escape('\\displaystyle ' + coloured(formula, colours), quote=True), ask)),
        'answer': answer,
        'script': [
            {'kind': 'figure'},
            {'kind': 'name', 'names': named_ones,
             'caption': '%s and %s are the two sides either side of the %d° angle'
                        % (toned('a'), toned('b'), degrees)},
            {'kind': 'drop', 'from': 'formula',
             'caption': word % (maths('%d^{\\circ}' % degrees), maths(ANGLE_TEX), maths(given))},
            {'kind': 'chips'},
        ],
        'board': {'kind': 'algebra', 'equation': AREA_FORMULA, 'letters': 'Aabs', 'colours': colours,
                  'positive': True,
                  'names': {'s': waiting}, 'values': {}},
    }


# ---- Pieces ------------------------------------------------------------------

def triangle(a, b, degrees):
    """The angle C at the bottom left, a along the bottom, b up to the top
    at degrees from it; drawn to scale (the angle is the point)."""
    theta = math.radians(degrees)
    return fit([[0, 0], [b * math.cos(theta), -b * math.sin(theta)], [a, 0]])


def make_sides(labels):
    """labels {name: (text, chip letter or None)} -> sides s1 (b), s2 (c), s3 (a)."""
    order = (('s1', 'b', 0, 1), ('s2', 'c', 1, 2), ('s3', 'a', 2, 0))
    sides = []
    for side_id, name, start, end in order:
        text, chip_letter = labels[name]
        pieces = []
        if text == 'x':
            pieces = [{'tex': 'x', 'family': 'x1'}]
        elif text:
            pieces = [{'tex': text, 'family': ''}]
        sides.append({'id': side_id, 'a': start, 'b': end, 'length': {}, 'text': text, 'pieces': pieces,
                      'given': bool(pieces), 'from': None, 'chip': chip_letter})
    return sides


def names(*letters):
    """The name step's names: a on s3, b on s1, c on s2, in their tones."""
    where = {'a': 's3', 'b': 's1', 'c': 's2'}
    return {where[letter]: {'name': letter, 'tone': TONES[letter]} for letter in letters}


def angle(degrees):
    return {'id': 'C', 'at': 0, 'length': {}, 'text': str(degrees),
            'pieces': [{'tex': str(degrees), 'family': ''}], 'given': True, 'from': None,
            'chip': named.ANGLE_KEY}


def chip(letter, value):
    return {'letter': letter, 'n': value, 'd': 1, 'tex': str(value)}


def named_tex(function, degrees):
    return '\\%s %d^{\\circ}' % (function, degrees)


def coloured(text, colours):
    """TeX with a, b, c and A in their colours (the named function is TeX already)."""
    out, at = [], 0
    while at < len(text):
        if text[at] == '\\':                  # a command (\cos, \frac): copied whole
            end = at + 1
            while end < len(text) and text[end].isalpha():
                end += 1
            out.append(text[at:end])
            at = end
            continue
        character = text[at]
        out.append('\\textcolor{%s}{%s}' % (colours[character], character) if character in 'abcA' else character)
        at += 1
    return ''.join(out)


def toned(name):
    return '<span class="tm-tone-%d">%s</span>' % (TONES[name], name)


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source, chip=None):
    extra = ' data-tm-chip="%s"' % chip if chip else ''
    return '<span data-tex="%s"%s></span>' % (html.escape(str(source), quote=True), extra)
