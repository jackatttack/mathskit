"""Angle questions: the angles of a shape, in x, add up to a known total.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, shape=None, easy=False) -> a question dict (contracts.py shape)

easy keeps the numbers kind: x, 2x or 3x and constants in tens.

Shapes:
    triangle        three angles adding up to 180, drawn to scale
    quadrilateral   four angles adding up to 360, not drawn accurately

Each angle is a length-style expression in x (lengths.py): 2x + 10, x,
50, and off the easy levels 120 - x and 2x - 10. At least two have x in
them, and their x never cancel, so there is something to collect and
solve. x is whole, and every angle is a sensible size once x is known.

Beyond contracts.py, a question has:
    points          corners [x, y] in drawing units, y down, clockwise
    sides           the edges, unlabelled (pieces empty, never given)
    angles          one per corner, in corner order:
                      id, at (corner index), length, text, pieces,
                      given (always True here), from (None)
    total           180 or 360; total_family ''
    x_drawn         the x the angles are worth
    note            'Not drawn accurately' for a quadrilateral, else ''
"""
import html
import math

from . import lengths

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (300, 190)            # drawing units the figure fits inside
X_VALUES = range(5, 31)
COEFFICIENTS = (0, 1, 1, 2, 2, 3, 4)   # x in one angle (repeats weight the draw)
CONSTANTS = range(0, 61, 5)
EASY_COEFFICIENTS = (0, 1, 1, 2, 3)
EASY_CONSTANTS = range(0, 61, 10)
# Negatives (not on easy levels): an angle that takes x away, 120 - x, and
# one with a number taken off, 2x - 10.
TAKE_AWAY_SHARE = 0.3
TAKE_AWAY_COEFFICIENTS = (-1, -1, -2)
TAKE_AWAY_CONSTANTS = range(60, 181, 10)
MINUS_SHARE = 0.25
MINUS_CONSTANTS = range(-30, 0, 5)
TRIANGLE_RANGE = (20, 120)       # every triangle angle between these once x is known
QUADRILATERAL_RANGE = (45, 160)

# ---- Rules (do not tune) ---------------------------------------------------
SHAPES = ('triangle', 'quadrilateral')
TOTALS = {'triangle': 180, 'quadrilateral': 360}
FACTS = {'triangle': 'Angles in a triangle add up to 180°',
         'quadrilateral': 'Angles in a quadrilateral add up to 360°'}


def question(rng, shape=None, easy=False):
    shape = shape or rng.choice(SHAPES)
    if shape not in TOTALS:
        raise ValueError('No angle shape %r; try one of %s' % (shape, ', '.join(SHAPES)))
    total = TOTALS[shape]
    x, expressions = pick_angles(rng, shape, easy)
    values = [lengths.value(expression, {'x': x}) for expression in expressions]
    points = triangle_points(values) if shape == 'triangle' else quadrilateral_points(rng)
    points = fit(points)
    angles = [{'id': 'a%d' % (index + 1), 'at': index, 'length': expression,
               'text': lengths.text(expression), 'pieces': lengths.pieces(expression),
               'given': True, 'from': None} for index, expression in enumerate(expressions)]
    sides = [{'id': 's%d' % (index + 1), 'a': index, 'b': (index + 1) % len(points), 'length': {},
              'text': '', 'pieces': [], 'given': False, 'from': None} for index in range(len(points))]
    equation = '%s = %d' % (' + '.join(angle['text'] for angle in angles), total)
    board_note = 'Solve for %s' % maths('x')
    note = 'Not drawn accurately' if shape == 'quadrilateral' else ''
    statement = 'Find the value of %s.%s' % (maths('x'), '<br><span class="tm-note">%s</span>' % note if note else '')
    return {
        'id': 'angles.%s%s' % (shape, '.easy' if easy else ''),
        'topic': 'angles',
        'shape': shape,
        'points': points,
        'sides': sides,
        'angles': angles,
        'statement': statement,
        'total': total,
        'total_family': '',
        'x_drawn': x,
        'note': note,
        'answer': x,
        'script': [{'kind': 'figure'},
                   {'kind': 'gather', 'caption': FACTS[shape], 'items': [angle['id'] for angle in angles]},
                   {'kind': 'board', 'caption': board_note}],
        'board': {'kind': 'algebra', 'equation': equation, 'letters': 'x'},
    }


def pick_angles(rng, shape, easy=False):
    """x and one expression per angle: all but the last drawn at random,
    the last made to bring the total up exactly."""
    count = 3 if shape == 'triangle' else 4
    low, high = TRIANGLE_RANGE if shape == 'triangle' else QUADRILATERAL_RANGE
    total = TOTALS[shape]
    coefficients = EASY_COEFFICIENTS if easy else COEFFICIENTS
    constants = EASY_CONSTANTS if easy else CONSTANTS
    while True:
        x = rng.choice(X_VALUES)
        expressions = [draw(rng, coefficients, constants, easy) for _ in range(count - 1)]
        values = [lengths.value(expression, {'x': x}) for expression in expressions]
        last = total - sum(values)
        coefficient = rng.choice(coefficients)
        if not easy and rng.random() < TAKE_AWAY_SHARE:
            coefficient = rng.choice(TAKE_AWAY_COEFFICIENTS)
        constant = last - coefficient * x
        # The last angle's number is whatever brings the total up: kind
        # numbers on easy levels, and never below the smallest minus allowed.
        if constant < (0 if easy else min(MINUS_CONSTANTS)) or (easy and constant % 10):
            continue
        expressions.append(lengths.make(coefficient, constant))
        values.append(last)
        with_x = sum(1 for expression in expressions if lengths.has_letter(expression))
        x_total = sum(expression.get('x', 0) for expression in expressions)
        if (with_x >= 2 and x_total and all(low <= value <= high for value in values) and
                all(expressions)):
            return x, expressions


def draw(rng, coefficients, constants, easy):
    """One angle's expression: 2x + 10, or (not easy) 120 - x or 2x - 10."""
    if not easy and rng.random() < TAKE_AWAY_SHARE:
        return lengths.make(rng.choice(TAKE_AWAY_COEFFICIENTS), rng.choice(TAKE_AWAY_CONSTANTS))
    coefficient = rng.choice(coefficients)
    if not easy and coefficient > 0 and rng.random() < MINUS_SHARE:
        return lengths.make(coefficient, rng.choice(MINUS_CONSTANTS))
    return lengths.make(coefficient, rng.choice(constants))


def triangle_points(values):
    """A triangle with these angles (corner order: bottom left, top,
    bottom right; clockwise on screen with y down)."""
    left, top, right = [math.radians(value) for value in values]
    base = 1.0
    reach = base * math.sin(right) / math.sin(top)          # bottom left to top (law of sines)
    return [[0.0, 0.0], [reach * math.cos(left), -reach * math.sin(left)], [base, 0.0]]


def quadrilateral_points(rng):
    """A convex quadrilateral, not to scale: top left, top right, bottom
    right, bottom left (clockwise on screen)."""
    wobble = lambda: rng.uniform(-0.12, 0.12)
    return [[0.05 + wobble(), 0.0 + wobble()], [1.0 + wobble(), 0.08 + wobble()],
            [1.1 + wobble(), 0.75 + wobble()], [0.0 + wobble(), 0.7 + wobble()]]


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
