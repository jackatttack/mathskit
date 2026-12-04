"""Trigonometry questions: a right-angled triangle, an angle and one side
given, another side to find.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, find='top') -> a question dict (contracts.py)

find:
    top     the side on top of the ratio (O for sin and tan, A for cos)
    under   the side underneath (H for sin and cos, A for tan): the board
            multiplies by the letter first
    either  one of the two

Angles are the exact ones whose ratio is a fraction (EXACT): sin 30 = 1/2,
cos 60 = 1/2, tan 45 = 1, so every answer is whole. On the board the ratio
is a named letter (S, C or T) drawn as sin θ: the student drags the angle
on as a chip (θ = 30°, named.py), which makes it sin 30°, worth its value:
a tap turns it into 1/2 (algebrakit's valueMove).

The steps, in phases: set up (the triangle with the angle, the two sides
in play named in their tones, then the teacher asking which of SOH CAH TOA holds
both: a wrong word says what it lacks), substitute (the formula falling
onto the board, the given length as a chip).

Beyond contracts.py, a question has:
    points       corners [x, y], y down, clockwise: right angle, top, right
    right_angle  0
    angles       one: the angle given, at corner 1 or 2
    sides        the known side labelled with its length (chip: its
                 letter), the side to find labelled x, the third blank
    chips        [{letter, n, d, tex}] the length given, then the angle
                 (named.angle_chip: θ = 30° for the ratio's letter)
    colours      {O, A, H, and the ratio's letter: colour}
    target       the letter to find; answer its length
"""
import html
import math

from . import named, teach

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (280, 220)
PAD = (56, 50)            # room round the shape for labels and the angle
# The exact angles: ratio, angle, value as (n, d), and the lengths of the
# side the value is shared from (whole answers either way).
EXACT = (
    ('sin', 30, (1, 2), range(4, 21, 2)),     # O = H/2: H even
    ('cos', 60, (1, 2), range(4, 21, 2)),     # A = H/2
    ('tan', 45, (1, 1), range(3, 13)),        # O = A
)
# Side colours by name: the same hexes as stage.css tones 1, 2 and 3.
COLOURS = {'O': '#2dd4bf', 'A': '#c084fc', 'H': '#facc15'}
TONES = {'O': 1, 'A': 2, 'H': 3}
RATIO_COLOUR = '#f0883e'

# ---- Rules (do not tune) ---------------------------------------------------
FINDS = ('top', 'under', 'either')
RATIOS = {'sin': ('S', 'O', 'H'), 'cos': ('C', 'A', 'H'), 'tan': ('T', 'O', 'A')}
WORDS = {'sin': 'SOH', 'cos': 'CAH', 'tan': 'TOA'}
WHERE = {'H': 'across from the right angle', 'O': 'across from {}°', 'A': 'next to {}°'}


def question(rng, find='top'):
    if find not in FINDS:
        raise ValueError('No trig question to find %r; try %s' % (find, ' or '.join(FINDS)))
    if find == 'either':
        find = rng.choice(('top', 'under'))
    ratio, degrees, (n, d), sizes = rng.choice(EXACT)
    letter, top, bottom = RATIOS[ratio]
    under_value = rng.choice(sizes)
    top_value = under_value * n // d
    values = {top: top_value, bottom: under_value}
    target, known = (top, bottom) if find == 'top' else (bottom, top)

    # Drawn to scale: the hypotenuse from the two sides in play.
    theta = math.radians(degrees)
    hypotenuse = values['H'] if 'H' in values else values['A'] / math.cos(theta)
    lengths = {'O': hypotenuse * math.sin(theta), 'A': hypotenuse * math.cos(theta)}
    at = rng.choice((1, 2))       # the angle at the top or the bottom right
    # Sides: s1 up the left (corners 0-1), s2 the hypotenuse (1-2), s3 the
    # bottom (2-0). O is the side across from the angle.
    names = {'s2': 'H', 's1': 'O' if at == 2 else 'A', 's3': 'A' if at == 2 else 'O'}
    by_name = {name: side_id for side_id, name in names.items()}
    points = fit([[0, 0], [0, -lengths[names['s1']]], [lengths[names['s3']], 0]])
    corners = {'s1': (0, 1), 's2': (1, 2), 's3': (2, 0)}
    sides = []
    for side_id in ('s1', 's2', 's3'):
        name = names[side_id]
        if name == known:
            text, pieces, chip = str(values[name]), [{'tex': str(values[name]), 'family': ''}], name
        elif name == target:
            text, pieces, chip = 'x', [{'tex': 'x', 'family': 'x1'}], None
        else:
            text, pieces, chip = '', [], None
        sides.append({'id': side_id, 'a': corners[side_id][0], 'b': corners[side_id][1],
                      'length': {}, 'text': text, 'pieces': pieces,
                      'given': bool(pieces), 'from': None, 'chip': chip})
    angle = {'id': 'theta', 'at': at, 'length': {}, 'text': str(degrees),
             'pieces': [{'tex': str(degrees), 'family': ''}], 'given': True, 'from': None,
             'chip': named.ANGLE_KEY}
    waiting = named.waiting(ratio)                  # sin θ, until the angle goes in
    ratio_tex = named.given(ratio, degrees)         # sin 30°, once it has
    formula = '%s = \\frac{%s}{%s}' % (waiting['tex'], coloured(top), coloured(bottom))
    colours = dict(COLOURS)
    colours[letter] = RATIO_COLOUR
    return {
        'id': 'trig.%s.%s' % (ratio, find),
        'topic': 'trig',
        'points': points,
        'right_angle': 0,
        'pad': list(PAD),
        'angles': [angle],
        'sides': sides,
        'chips': [{'letter': known, 'n': values[known], 'd': 1, 'tex': str(values[known])},
                  named.angle_chip(letter, ratio, degrees, (n, d))],
        'colours': colours,
        'target': target,
        'statement': ('Find the length of the side marked %s.<br>'
                      '<span class="tm-later" data-tm-formula data-tex="%s"></span>'
                      % (maths('x'), html.escape(formula, quote=True))),
        'answer': values[target],
        'script': [
            {'kind': 'figure', 'phase': 'setup'},
            # Only the two sides in play are named, so SOH CAH TOA is the
            # one real choice.
            {'kind': 'name', 'phase': 'setup',
             'names': {side_id: {'name': name, 'tone': TONES[name]}
                       for side_id, name in names.items() if name in (known, target)},
             'caption': '%s is %s, and %s is %s'
                        % (tone(known), WHERE[known].format(degrees),
                           tone(target), WHERE[target].format(degrees)),
             # The student names them first, by tapping the sides (teach.side_asks).
             'ask': teach.side_asks(names, (known, target), '%d\u00b0' % degrees)},
            # The teacher asks which ratio; a wrong word says what it lacks.
            {'kind': 'ratio', 'phase': 'setup', 'ask': True,
             'use': WORDS[ratio], 'sides': [known, target],
             'prompt': 'We know %s and want %s. Which of SOH CAH TOA has both?'
                       % (tone(known), tone(target)),
             'why': why_not(WORDS[ratio], (known, target)),
             'caption': 'We know %s and want %s: %s has both, so %s'
                        % (tone(known), tone(target), WORDS[ratio], maths(formula))},
            {'kind': 'drop', 'phase': 'substitute', 'from': 'formula',
             'caption': 'Drag %s onto %s and %s onto %s, then tap %s'
                        % (values[known], tone(known), maths('%d^{\\circ}' % degrees),
                           maths(named.ANGLE_TEX), maths(ratio_tex))},
            {'kind': 'chips', 'phase': 'substitute'},
        ],
        'board': {'kind': 'algebra', 'equation': '%s = %s/%s' % (letter, top, bottom),
                  'letters': letter + top + bottom, 'colours': colours, 'positive': True,
                  'names': {letter: waiting}, 'values': {}},
    }


def coloured(name):
    return '\\textcolor{%s}{%s}' % (COLOURS[name], name)


def tone(name):
    return '<span class="tm-tone-%d">%s</span>' % (TONES[name], name)


def why_not(use, sides):
    """The teaching line for each wrong word: the side in play it has no room for."""
    lines = {}
    for ratio, word in WORDS.items():
        if word == use:
            continue
        _, top, bottom = RATIOS[ratio]
        missing = [side for side in sides if side not in (top, bottom)]
        lines[word] = '%s links %s and %s: it has no %s.' % (
            word, tone(top), tone(bottom), ' and no '.join(tone(side) for side in missing))
    return lines


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
