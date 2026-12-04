"""Shapes and formulas: a formula put to work on a picture.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind) -> a question dict (contracts.py)

2026-12-04: formula questions are nicer starting from a picture: a
triangle labelled with its base and height, a circle with its radius, a
cuboid with its edges. The lengths are chips that fly out of their labels;
the formula is hidden until the student says which it is (teach.py); then
it drops onto the board and the numbers go in (held until multiplied).

kinds:
    triangle_area     A = bh/2: the base and the (dashed) height given
    triangle_height   A = bh/2: the area and the base given, find h
    circle_area       A = πr²: the radius, or the diameter (half it first)
    circumference     C = 2πr: the radius, or the diameter
    semicircle_area   A = πr²/2: the diameter along the bottom, or a radius
    circle_radius     A = πr²: the area as 25π given, find r
    cuboid_volume     V = lwh
    cuboid_length     V = lwh: the volume and two edges given, find h
    cylinder_volume   V = πr²h

Answers with π stay in terms of π (25π cm²; 2026-12-04: numberkit
can turn them into decimals later). π is the board letter Q, named \\pi:
an uppercase letter sorts first, so πr² is written π before r. π is a
constant (algebrakit: an answer may keep it), so A = 25π is solved; such
questions have answer None and exact '25Q', as the engine writes it. Finding
r from 25π is a subject board (r): π moves across like any other letter.

Beyond contracts.py, a question has:
    points, sides       the figure; a side's chip is the letter its label gives
    outline             point indexes of the filled shape (figure.js)
    curves              [{points, dashed}] circles, arcs and ellipses
    chips, colours      as formulas.py; target, the letter to find
    radius_from         the diameter, when it is given instead of the radius
                        (teach.py asks for the radius first)
    unit                cm, cm² or cm³ for the answer
"""
import html
import math

from . import named, sketch

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (260, 180)
PAD = (70, 46)
STEPS = 48                    # points round a whole circle
TILT = 0.35                   # an ellipse's height against its width (a cylinder's ends)
DEPTH = (0.5, 30)             # a cuboid's depth drawn: share of the width, angle in degrees
DIAMETER_SHARE = 0.5          # share of circle questions that give the diameter
UNIT = 'cm'
LETTER_COLOURS = {'A': '#58a6ff', 'C': '#58a6ff', 'V': '#58a6ff', 'b': '#3fb950', 'h': '#d2a8ff',
                  'r': '#3fb950', 'l': '#3fb950', 'w': '#f778ba',
                  'Q': '#f0883e'}   # π (board letter Q) in the number orange: it is a number

# Labels sit on a side's outward side, to the left of a -> b on screen:
# so a bottom edge runs right to left (figure.js, snapshot.py).

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('triangle_area', 'triangle_height', 'circle_area', 'circumference', 'semicircle_area',
         'circle_radius', 'cuboid_volume', 'cuboid_length', 'cylinder_volume')
PI = 'Q'                      # π on the board (named \pi)
PI_NAME = {PI: {'tex': '\\pi', 'text': '\u03c0', 'constant': True}}   # an answer may keep it
FORMULAS = {
    'triangle': ('A = bh/2', 'A = \\frac{bh}{2}'),
    'circle_area': ('A = Qr^2', 'A = \\pi r^2'),
    'circumference': ('C = 2Qr', 'C = 2\\pi r'),
    'semicircle': ('A = Qr^2/2', 'A = \\frac{\\pi r^2}{2}'),
    'cuboid': ('V = lwh', 'V = lwh'),
    'cylinder': ('V = Qr^2h', 'V = \\pi r^2 h'),
}


def question(rng, kind):
    if kind not in KINDS:
        raise ValueError('No shapes question %r; try one of %s' % (kind, ', '.join(KINDS)))
    return BUILDERS[kind](rng)


# ---- Triangles ---------------------------------------------------------------

def triangle(rng, find_height):
    while True:
        b, h = rng.randint(3, 16), rng.randint(3, 14)
        if (b * h) % 2 == 0:
            break
    area = b * h // 2
    tall = sketch.ratio(h, b)
    lean = rng.uniform(0.25, 0.75)
    points = fit([[0, 0], [1, 0], [lean, -tall], [lean, 0]])   # A, B, the top, the foot
    sides = [side('base', 1, 0, str(b), 'b'), side('right', 1, 2), side('left', 2, 0),
             side('height', 2, 3, 'h' if find_height else str(h), None if find_height else 'h', dashed=True)]
    if find_height:
        chips = [chip('A', area), chip('b', b)]
        ask = 'The area of the triangle is %s %s². Find its height %s.' % (
            maths(area, chip_letter='A'), UNIT, letter_maths('h'))
        target, answer, unit = 'h', h, UNIT
    else:
        chips = [chip('b', b), chip('h', h)]
        ask = 'Find the area of the triangle.'
        target, answer, unit = 'A', area, UNIT + '²'
    return built('shapes.triangle_%s' % ('height' if find_height else 'area'), 'triangle',
                 points, sides, chips, target, answer, unit, ask, note=True,
                 outline=[0, 1, 2], right_marks=[[3, 1, 2]])


# ---- Circles -----------------------------------------------------------------

def circle_question(rng, kind):
    r = rng.randint(2, 12)
    by_diameter = kind != 'circle_radius' and rng.random() < DIAMETER_SHARE
    semicircle = kind == 'semicircle_area'
    if semicircle:
        by_diameter = by_diameter or r % 2 == 0 and rng.random() < 0.5
        ring = [[math.cos(math.pi * k / (STEPS // 2)), -math.sin(math.pi * k / (STEPS // 2))]
                for k in range(STEPS // 2 + 1)]
    else:
        ring = [[math.cos(2 * math.pi * k / STEPS), math.sin(2 * math.pi * k / STEPS)] for k in range(STEPS)]
    centre = len(ring)
    points = fit(ring + [[0, 0]], keep_square=True)
    if semicircle:
        curves = [{'points': list(range(len(ring)))}]
        outline = list(range(len(ring)))
    else:
        curves = [{'points': list(range(len(ring))) + [0]}]
        outline = list(range(len(ring)))
    given_r = kind != 'circle_radius'
    if by_diameter:
        far = len(ring) - 1 if semicircle else STEPS // 2
        ends = (0, far) if semicircle else (far, 0)        # a semicircle's label below its flat edge
        sides = [side('diameter', ends[0], ends[1], str(2 * r), 'r')]
    else:
        to = STEPS // 4 if semicircle else 0
        sides = [side('radius', centre, to, str(r) if given_r else 'r', 'r' if given_r else None)]
    if semicircle:
        if not by_diameter:
            sides.append(side('diameter', len(ring) - 1, 0))
        formula_key, target, unit = 'semicircle', 'A', UNIT + '²'
        ask = 'Find the area of the semicircle. Give your answer in terms of %s.' % maths('\\pi')
    elif kind == 'circumference':
        formula_key, target, unit = 'circumference', 'C', UNIT
        ask = 'Find the circumference of the circle. Give your answer in terms of %s.' % maths('\\pi')
    elif kind == 'circle_area':
        formula_key, target, unit = 'circle_area', 'A', UNIT + '²'
        ask = 'Find the area of the circle. Give your answer in terms of %s.' % maths('\\pi')
    else:
        formula_key, target, unit = 'circle_area', 'r', UNIT
        area_tex = '%d\\pi' % (r * r)
        ask = 'The area of the circle is %s %s². Find its radius %s.' % (
            maths(area_tex, chip_letter='A'), UNIT, letter_maths('r'))
    if kind == 'circle_radius':
        chips = [{'letter': 'A', 'n': r * r, 'd': 1, 'l': {PI: 1}, 'tex': '%d\\pi' % (r * r)}]
        answer, subject, exact = r, 'r', None
    else:
        chips = [chip('r', r)]
        answer, subject = None, None                   # in terms of π: exact holds the answer
        exact = {'circle_area': r * r, 'circumference': 2 * r}.get(kind)
    question = built('shapes.%s' % kind, kind.split('_')[0], points, sides, chips, target, answer, unit, ask,
                     outline=outline, curves=curves, formula_key=formula_key, subject=subject,
                     pad=list(PAD) if not semicircle else [PAD[0], PAD[1] + 10])
    if by_diameter:
        question['radius_from'] = 2 * r
    if semicircle:
        exact = pi_text(r * r, 2)
    elif exact is not None:
        exact = pi_text(exact, 1)
    if exact is not None:
        question['exact'] = exact
    return question


# ---- Solids ------------------------------------------------------------------

def cuboid(rng, find_length):
    l, w, h = rng.randint(2, 12), rng.randint(2, 8), rng.randint(2, 10)
    volume = l * w * h
    long_, tall = 1.0, sketch.ratio(h, l)
    angle = math.radians(DEPTH[1])
    deep = DEPTH[0] * sketch.ratio(w, l)
    off = [deep * math.cos(angle), -deep * math.sin(angle)]
    front = [[0, 0], [long_, 0], [long_, -tall], [0, -tall]]
    back = [[x + off[0], y + off[1]] for x, y in front]
    points = fit(front + back)
    sides = [side('length', 1, 0, str(l), 'l'), side('height', 2, 1, 'h' if find_length else str(h),
                                                       None if find_length else 'h'),
             side('top', 2, 3), side('left', 3, 0), side('width', 5, 1, str(w), 'w'),
             side('back right', 5, 6), side('back top', 6, 7), side('top right', 2, 6), side('top left', 3, 7),
             side('hidden bottom', 4, 5, dashed=True), side('hidden left', 4, 7, dashed=True),
             side('hidden front', 0, 4, dashed=True)]
    if find_length:
        chips = [chip('V', volume), chip('l', l), chip('w', w)]
        ask = 'The volume of the cuboid is %s %s³. Find its height %s.' % (
            maths(volume, chip_letter='V'), UNIT, letter_maths('h'))
        target, answer, unit = 'h', h, UNIT
    else:
        chips = [chip('l', l), chip('w', w), chip('h', h)]
        ask = 'Find the volume of the cuboid.'
        target, answer, unit = 'V', volume, UNIT + '³'
    return built('shapes.cuboid_%s' % ('length' if find_length else 'volume'), 'cuboid', points, sides, chips,
                 target, answer, unit, ask, note=True, outline=[0, 1, 5, 6, 7, 3])


def cylinder(rng):
    r, h = rng.randint(2, 8), rng.randint(2, 12)
    tall = sketch.ratio(h, 2 * r) * 2
    top = [[math.cos(2 * math.pi * k / STEPS), -tall + TILT * math.sin(2 * math.pi * k / STEPS)]
           for k in range(STEPS)]
    bottom = [[x, y + tall] for x, y in top]
    points = fit(top + bottom + [[0, -tall]])
    centre, half = 2 * STEPS, STEPS // 2
    back_top = list(range(half, STEPS)) + [0]                  # over the back, left to right
    front_bottom = [STEPS + k for k in range(0, half + 1)]     # under the front, right to left
    curves = [{'points': list(range(STEPS)) + [0]},
              {'points': front_bottom},
              {'points': [STEPS + k for k in range(half, STEPS)] + [STEPS], 'dashed': True}]
    sides = [side('radius', centre, 0, str(r), 'r'), side('height', 0, STEPS, str(h), 'h'),
             side('left', half, STEPS + half)]
    ask = 'Find the volume of the cylinder. Give your answer in terms of %s.' % maths('\\pi')
    made = built('shapes.cylinder_volume', 'cylinder', points, sides, [chip('r', r), chip('h', h)], 'V',
                 None, UNIT + '³', ask, note=True, outline=back_top + front_bottom, curves=curves,
                 )
    made['exact'] = pi_text(r * r * h, 1)
    return made


def pi_text(n, d):
    """n\u03c0/d as algebrakit's engine writes the answer (Q is \u03c0, lowest terms)."""
    common = math.gcd(n, d)
    n, d = n // common, d // common
    return '%dQ' % n + ('' if d == 1 else '/%d' % d)


BUILDERS = {
    'triangle_area': lambda rng: triangle(rng, False),
    'triangle_height': lambda rng: triangle(rng, True),
    'circle_area': lambda rng: circle_question(rng, 'circle_area'),
    'circumference': lambda rng: circle_question(rng, 'circumference'),
    'semicircle_area': lambda rng: circle_question(rng, 'semicircle_area'),
    'circle_radius': lambda rng: circle_question(rng, 'circle_radius'),
    'cuboid_volume': lambda rng: cuboid(rng, False),
    'cuboid_length': lambda rng: cuboid(rng, True),
    'cylinder_volume': cylinder,
}


# ---- Putting a question together ---------------------------------------------

def built(question_id, shape, points, sides, chips, target, answer, unit, ask, note=False, outline=None,
          curves=None, right_marks=None, formula_key=None, subject=None, pad=None):
    equation, formula_tex = FORMULAS[formula_key or shape]
    letters = ''.join(sorted(set(c for c in equation if c.isalpha())))
    colours = {letter: LETTER_COLOURS[letter] for letter in letters if letter in LETTER_COLOURS}
    statement = '<span data-tex="%s" data-tm-formula></span><br>%s%s' % (
        html.escape('\\displaystyle ' + coloured(formula_tex, colours), quote=True), ask,
        '<br>' + sketch.NOTE if note else '')
    board = {'kind': 'algebra', 'equation': equation, 'letters': letters, 'colours': colours}
    if PI in letters:
        board['names'], board['values'] = dict(PI_NAME), {}
    if subject:
        board['subject'] = subject
    if PI in letters or subject:
        board['positive'] = True
    caption = 'Drag each number onto its letter, then find %s' % letter_maths(target, colours)
    question = {
        'id': question_id, 'topic': 'shapes', 'shape': shape, 'points': points, 'sides': sides,
        'pad': pad or list(PAD), 'formula_key': formula_key or shape, 'chips': chips, 'colours': colours, 'target': target,
        'statement': statement, 'answer': answer, 'unit': unit,
        'script': [{'kind': 'figure'},
                   {'kind': 'drop', 'from': 'formula', 'caption': caption},
                   {'kind': 'chips'}],
        'board': board,
    }
    for key, value in (('outline', outline), ('curves', curves), ('right_marks', right_marks)):
        if value:
            question[key] = value
    return question


def side(side_id, a, b, text='', chip_letter=None, dashed=False):
    pieces = []
    if text and text.isalpha():
        pieces = [{'tex': text, 'family': 'x1'}]
    elif text:
        pieces = [{'tex': text, 'family': ''}]
    made = {'id': side_id.replace(' ', '_'), 'a': a, 'b': b, 'length': {}, 'text': text, 'pieces': pieces,
            'given': bool(pieces), 'from': None, 'chip': chip_letter}
    if dashed:
        made['dashed'] = True
    return made


def chip(letter, value):
    return {'letter': letter, 'n': value, 'd': 1, 'tex': str(value)}


def fit(points, keep_square=False):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def coloured(tex, colours):
    """TeX with the formula's letters in their colours (commands copied whole)."""
    out, at = [], 0
    while at < len(tex):
        if tex[at] == '\\':
            end = at + 1
            while end < len(tex) and tex[end].isalpha():
                end += 1
            command = tex[at:end]
            if command == '\\pi' and PI in colours:   # π takes its colour too (a command, not a letter)
                command = '\\textcolor{%s}{\\pi}' % colours[PI]
            out.append(command)
            at = end
            continue
        character = tex[at]
        out.append('\\textcolor{%s}{%s}' % (colours[character], character) if character in colours else character)
        at += 1
    return ''.join(out)


def letter_maths(letter, colours=None):
    colours = colours or LETTER_COLOURS
    return maths('\\textcolor{%s}{%s}' % (colours[letter], letter) if letter in colours else letter)


def maths(source, chip_letter=None):
    extra = ' data-tm-chip="%s"' % chip_letter if chip_letter else ''
    return '<span data-tex="%s"%s></span>' % (html.escape(str(source), quote=True), extra)
