"""Polygon questions: angle sums, missing angles, and sides from angles.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind='sum') -> a question dict (contracts.py)

kind:
    sum        the interior angles of an n-gon add up to S: the polygon
               splits into n - 2 triangles from one corner, then
               S = 180(n - 2) drops onto the board and n comes as a chip
    missing    a pentagon or hexagon with its angles in x: split, then the
               angles gather into a sum equal to 180(n - 2); solve for x
    exterior   part of a regular polygon with its exterior angle e: n of
               them make 360, so en = 360 (written 40n = 360); find n
    interior   part of a regular polygon with its interior angle: first
               e + interior = 180 (a straight line) on one board, the
               answer carried onto the exterior angle, then 40n = 360

The regular polygons are those with a whole exterior angle (REGULAR).
Part of a polygon is drawn (four sides, an arch) so the drawing never gives n
away; its turn is held in a readable range (not drawn accurately).

Beyond contracts.py, a question has:
    points, sides        the corners and sides (open: no fill, for part
                         of a polygon)
    angles               interior angles shown (missing: all, in x;
                         interior: the one given)
    exterior             exterior angles: {id, at, before, after, pieces,
                         given} (figure.js drawExterior)
    total, total_family  missing: the angle sum, for gather
"""
import html
import math

from . import lengths

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (280, 220)
PAD = (60, 56)
OPEN_PAD = (56, 84)       # part of a polygon: room above for the carried-on side and its label
SUM_SIDES = range(5, 11)                  # sum: pentagon to decagon
MISSING_SIDES = (5, 6)
MISSING_RANGE = (80, 170)                 # every angle between these once x is known
X_VALUES = range(5, 31)
COEFFICIENTS = (0, 0, 1, 1, 2, 3)   # x in an angle (repeats weight the draw: some plain numbers)
CONSTANTS = range(0, 81, 5)
REGULAR = (5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36)   # 360/n whole
DRAWN_TURN = (34, 72)                     # degrees: the turn drawn at a corner of part of a polygon
COLOURS = {'n': '#2dd4bf', 'S': '#facc15', 'e': '#c084fc'}

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('sum', 'missing', 'exterior', 'interior')
NAMES = {5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon', 9: 'nonagon', 10: 'decagon'}
NOTE = '<span class="tm-note">Not drawn accurately</span>'
FORMULA = 'S = 180(n - 2)'


def question(rng, kind='sum'):
    if kind not in KINDS:
        raise ValueError('No polygon question of kind %r; try one of %s' % (kind, ', '.join(KINDS)))
    return {'sum': angle_sum, 'missing': missing, 'exterior': exterior,
            'interior': interior}[kind](rng)


# ---- The kinds -------------------------------------------------------------

def angle_sum(rng):
    n = rng.choice(SUM_SIDES)
    total = 180 * (n - 2)
    formula_tex = '\\textcolor{%s}{S} = 180(\\textcolor{%s}{n} - 2)' % (COLOURS['S'], COLOURS['n'])
    return {
        'id': 'polygons.sum',
        'topic': 'polygons',
        'points': regular(n, rng),
        'sides': plain_sides(n),
        'pad': list(PAD),
        'chips': [{'letter': 'n', 'n': n, 'd': 1, 'tex': str(n)}],
        'colours': dict(COLOURS),
        'statement': ('Find the sum of the interior angles of a %s '
                      '(<span data-tm-chip="n">%d sides</span>).<br>'
                      '<span data-tex="%s" data-tm-formula></span>'
                      % (NAMES[n], n, html.escape(formula_tex, quote=True))),
        'answer': total,
        'script': [
            {'kind': 'figure'},
            {'kind': 'split', 'from': 0,
             'caption': '%d sides make %d triangles from one corner, each 180°' % (n, n - 2)},
            {'kind': 'drop', 'from': 'formula', 'caption': 'Drag %d onto %s' % (n, tone('n'))},
            {'kind': 'chips'},
        ],
        'board': {'kind': 'algebra', 'equation': FORMULA, 'letters': 'Sn', 'colours': dict(COLOURS)},
    }


def missing(rng):
    n = rng.choice(MISSING_SIDES)
    total = 180 * (n - 2)
    x, expressions = pick_angles(rng, n, total)
    angles = [{'id': 'a%d' % (index + 1), 'at': index, 'length': expression,
               'text': lengths.text(expression), 'pieces': lengths.pieces(expression),
               'given': True, 'from': None} for index, expression in enumerate(expressions)]
    equation = '%s = %d' % (' + '.join(angle['text'] for angle in angles), total)
    return {
        'id': 'polygons.missing',
        'topic': 'polygons',
        'points': regular(n, rng, wobble=0.1),
        'sides': plain_sides(n),
        'angles': angles,
        'statement': 'Find the value of %s.<br>%s' % (maths('x'), NOTE),
        'total': total,
        'total_family': '',
        'answer': x,
        'script': [
            {'kind': 'figure'},
            {'kind': 'split', 'from': 0,
             'caption': '%d triangles: %d × 180° = %d°' % (n - 2, n - 2, total)},
            {'kind': 'gather', 'caption': 'The angles of a %s add up to %d°' % (NAMES[n], total),
             'items': [angle['id'] for angle in angles]},
            {'kind': 'board', 'caption': 'Solve for %s' % maths('x')},
        ],
        'board': {'kind': 'algebra', 'equation': equation, 'letters': 'x'},
    }


def exterior(rng):
    n = rng.choice(REGULAR)
    e = 360 // n
    points, corner = part_of_polygon(e)
    return {
        'id': 'polygons.exterior',
        'topic': 'polygons',
        'open': True,
        'points': points,
        'sides': open_sides(),
        'pad': list(OPEN_PAD),
        'exterior': [exterior_angle(corner, str(e), True)],
        'statement': ('Part of a regular polygon. Each exterior angle is %d°. '
                      'How many sides does it have?<br>%s' % (e, NOTE)),
        'answer': n,
        'script': [
            {'kind': 'figure'},
            {'kind': 'board', 'caption': 'The exterior angles add up to 360°: %s of them, each %d°'
                                         % (tone('n'), e)},
        ],
        'board': {'kind': 'algebra', 'equation': '%dn = 360' % e, 'letters': 'n', 'colours': dict(COLOURS)},
    }


def interior(rng):
    n = rng.choice(REGULAR)
    e = 360 // n
    inside = 180 - e
    points, corner = part_of_polygon(e)
    first = {'kind': 'algebra', 'equation': 'e + %d = 180' % inside, 'letters': 'e', 'colours': dict(COLOURS)}
    second = {'kind': 'algebra', 'equation': '%dn = 360' % e, 'letters': 'n', 'colours': dict(COLOURS)}
    angle = {'id': 'inside', 'at': corner, 'length': {}, 'text': str(inside),
             'pieces': [{'tex': str(inside), 'family': ''}], 'given': True, 'from': None}
    return {
        'id': 'polygons.interior',
        'topic': 'polygons',
        'open': True,
        'points': points,
        'sides': open_sides(),
        'pad': list(OPEN_PAD),
        'angles': [angle],
        'exterior': [exterior_angle(corner, 'e', False)],
        'statement': ('Part of a regular polygon. Each interior angle is %d°. '
                      'How many sides does it have?<br>%s' % (inside, NOTE)),
        'answer': n,
        'script': [
            {'kind': 'figure'},
            {'kind': 'board', 'board': first,
             'caption': 'The exterior angle %s and %d° make a straight line: 180°' % (tone('e'), inside)},
            {'kind': 'solve', 'answer': str(e), 'caption': 'Find %s, the exterior angle' % tone('e')},
            {'kind': 'carry', 'side': 'outside', 'key': 'e', 'tex': str(e),
             'caption': 'Each exterior angle is %d°' % e},
            {'kind': 'board', 'board': second,
             'caption': 'The exterior angles add up to 360°: %s of them, each %d°' % (tone('n'), e)},
        ],
        'board': second,
    }


# ---- Helpers ---------------------------------------------------------------

def pick_angles(rng, n, total):
    """x and an expression per angle, the last made to bring the total up."""
    low, high = MISSING_RANGE
    while True:
        x = rng.choice(X_VALUES)
        expressions = [lengths.make(rng.choice(COEFFICIENTS), rng.choice(CONSTANTS)) for _ in range(n - 1)]
        values = [lengths.value(expression, {'x': x}) for expression in expressions]
        last = total - sum(values)
        coefficient = rng.choice(COEFFICIENTS)
        constant = last - coefficient * x
        if constant < 0:
            continue
        expressions.append(lengths.make(coefficient, constant))
        values.append(last)
        with_x = sum(1 for expression in expressions if lengths.has_letter(expression))
        if with_x >= 2 and all(low <= value <= high for value in values) and all(expressions):
            return x, expressions


def regular(n, rng, wobble=0.0):
    """A regular n-gon (a flat side at the bottom), corners clockwise on
    screen (y down); wobble nudges each corner for a not-regular look."""
    points = []
    for k in range(n):
        theta = math.pi / 2 + math.pi / n + 2 * math.pi * k / n
        nudge = 1 + (rng.uniform(-wobble, wobble) if wobble else 0)
        points.append([math.cos(theta) * nudge, math.sin(theta) * nudge])
    return fit(points)


def part_of_polygon(e):
    """Five corners of a polygon turning by e (held in DRAWN_TURN) at each,
    across its top like an arch: corners clockwise on screen. Returns the
    points and the corner the angles are marked at (the top one, 2)."""
    turn = math.radians(min(DRAWN_TURN[1], max(DRAWN_TURN[0], e)))
    points = [[math.cos(-math.pi / 2 + turn * (k - 2)), math.sin(-math.pi / 2 + turn * (k - 2))]
              for k in range(5)]
    return fit(points), 2


def exterior_angle(corner, text, given):
    pieces = [{'tex': text, 'family': '' if text != 'e' else 'e1'}]
    return {'id': 'outside', 'at': corner, 'before': corner - 1, 'after': corner + 1,
            'pieces': pieces, 'given': given}


def plain_sides(n):
    return [{'id': 's%d' % (k + 1), 'a': k, 'b': (k + 1) % n, 'length': {}, 'text': '', 'pieces': [],
             'given': False, 'from': None} for k in range(n)]


def open_sides():
    return [{'id': 's%d' % (k + 1), 'a': k, 'b': k + 1, 'length': {}, 'text': '', 'pieces': [],
             'given': False, 'from': None} for k in range(4)]


def tone(letter):
    tones = {'n': 1, 'e': 2, 'S': 3}
    return '<span class="tm-tone-%d">%s</span>' % (tones[letter], letter)


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
