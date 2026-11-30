"""Angle facts: angles in x on a straight line, around a point, and in an
isosceles triangle; find x.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, fact='line') -> a question dict (contracts.py)

fact:
    line        three angles at a point on a straight line: they add up
                to 180 (the line is traced first)
    point       three or four angles around a point: they add up to 360
    isosceles   two equal sides (tick marks): the base angles are equal,
                so one base angle's label is copied onto the other, then
                the three add up to 180

Drawn to scale (the angles are real). The script: the figure; trace
(line) or copy (isosceles); gather (the labels fly down into a sum equal
to the total); the board.

Beyond contracts.py, a question has:
    points, sides   the lines (open for line and point: no fill)
    angles          line and point: angles between rays; isosceles: at the
                    corners, one base angle hidden until copied
    ticks           isosceles: the equal sides
    total, total_family   for gather
"""
import html
import math

from . import lengths

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (280, 200)
PAD = (50, 44)
X_VALUES = range(5, 26)
COEFFICIENTS = (0, 1, 1, 2, 3, 4)          # x in an angle (repeats weight the draw)
CONSTANTS = range(0, 61, 5)
LINE_RANGE = (30, 110)                     # each angle on a line once x is known
POINT_RANGE = (55, 165)                    # ...around a point
BASE_RANGE = (40, 75)                      # an isosceles triangle's base angles

# ---- Rules (do not tune) ---------------------------------------------------
FACTS = ('line', 'point', 'isosceles')


def question(rng, fact='line'):
    if fact not in FACTS:
        raise ValueError('No angle fact %r; try one of %s' % (fact, ', '.join(FACTS)))
    return {'line': on_a_line, 'point': around_a_point, 'isosceles': isosceles}[fact](rng)


# ---- The facts -------------------------------------------------------------

def on_a_line(rng):
    x, expressions, values = pick(rng, 3, 180, LINE_RANGE)
    # The centre, the line's ends, then a ray between each pair of angles.
    turns = [0, values[0], values[0] + values[1], 180]
    points = [[0.0, 0.0]] + [ray(turn) for turn in turns]      # 1 right end, 4 left end
    angles = [ray_angle(index, 1 + index, 2 + index, expression)
              for index, expression in enumerate(expressions)]
    sides = [side('line', 1, 4), side('r1', 0, 2), side('r2', 0, 3)]
    return finish('facts.line', rng, points, sides, angles, x, 180, open_=True, script=[
        {'kind': 'figure'},
        {'kind': 'trace', 'lines': [[4, 1]], 'items': [a['id'] for a in angles],
         'caption': 'Angles on a straight line add up to 180°'},
    ])


def around_a_point(rng):
    count = rng.choice((3, 4))
    x, expressions, values = pick(rng, count, 360, POINT_RANGE)
    start = rng.choice(range(0, 90, 10))
    turns, total = [], start
    for value in values:
        turns.append(total)
        total += value
    points = [[0.0, 0.0]] + [ray(turn) for turn in turns]
    angles = [ray_angle(index, 1 + index, 1 + (index + 1) % count, expression)
              for index, expression in enumerate(expressions)]
    sides = [side('r%d' % (k + 1), 0, k + 1) for k in range(count)]
    return finish('facts.point', rng, points, sides, angles, x, 360, open_=True, script=[{'kind': 'figure'}])


def isosceles(rng):
    while True:
        x = rng.choice(X_VALUES)
        base = rng.choice(range(BASE_RANGE[0], BASE_RANGE[1] + 1))
        top = 180 - 2 * base
        a, b = rng.choice(COEFFICIENTS), rng.choice(COEFFICIENTS)
        if not (a or b):
            continue
        if base - a * x >= 0 and top - b * x >= 0:
            break
    base_length, top_length = lengths.make(a, base - a * x), lengths.make(b, top - b * x)
    rise = math.tan(math.radians(base))
    points = [[0.0, 0.0], [0.5, -0.5 * rise], [1.0, 0.0]]       # base left, top, base right
    angles = [corner_angle('a1', 0, base_length, True), corner_angle('a2', 1, top_length, True),
              corner_angle('a3', 2, base_length, False)]
    sides = [side('s1', 0, 1), side('s2', 1, 2), side('s3', 2, 0)]
    return finish('facts.isosceles', rng, points, sides, angles, x, 180, ticks=['s1', 's2'], script=[
        {'kind': 'figure'},
        {'kind': 'copy', 'from': 'a1', 'to': 'a3',
         'caption': 'Two equal sides: the base angles are equal'},
    ])


# ---- Helpers ---------------------------------------------------------------

def finish(question_id, rng, points, sides, angles, x, total, open_=False, ticks=None, script=()):
    facts = {180: 'They add up to 180°', 360: 'Angles around a point add up to 360°'}
    if question_id == 'facts.isosceles':
        facts[180] = 'Angles in a triangle add up to 180°'
    equation = '%s = %d' % (' + '.join(angle['text'] for angle in angles), total)
    made = {
        'id': question_id,
        'topic': 'facts',
        'points': fit(points),
        'sides': sides,
        'pad': list(PAD),
        'angles': angles,
        'statement': 'Find the value of %s.' % maths('x'),
        'total': total,
        'total_family': '',
        'answer': x,
        'script': list(script) + [
            {'kind': 'gather', 'caption': facts[total], 'items': [angle['id'] for angle in angles]},
            {'kind': 'board', 'caption': 'Solve for %s' % maths('x')},
        ],
        'board': {'kind': 'algebra', 'equation': equation, 'letters': 'x'},
    }
    if open_:
        made['open'] = True
    if ticks:
        made['ticks'] = ticks
    return made


def pick(rng, count, total, bounds):
    """x, an expression per angle and the angles' values: all but the last
    drawn, the last made up to the total; at least two in x."""
    low, high = bounds
    while True:
        x = rng.choice(X_VALUES)
        expressions = [lengths.make(rng.choice(COEFFICIENTS), rng.choice(CONSTANTS)) for _ in range(count - 1)]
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
            return x, expressions, values


def ray(turn):
    """The end of a ray turned this many degrees from pointing right,
    anticlockwise on screen (y down)."""
    angle = math.radians(turn)
    return [math.cos(angle), -math.sin(angle)]


def ray_angle(index, a, b, expression):
    return {'id': 'a%d' % (index + 1), 'at': 0, 'rays': [a, b], 'length': expression,
            'text': lengths.text(expression), 'pieces': lengths.pieces(expression),
            'given': True, 'from': None}


def corner_angle(angle_id, at, expression, given):
    return {'id': angle_id, 'at': at, 'length': expression, 'text': lengths.text(expression),
            'pieces': lengths.pieces(expression), 'given': given, 'from': None}


def side(side_id, a, b):
    return {'id': side_id, 'a': a, 'b': b, 'length': {}, 'text': '', 'pieces': [],
            'given': False, 'from': None}


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
