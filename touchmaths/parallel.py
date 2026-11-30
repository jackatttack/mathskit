"""Parallel lines: two angles in x related by a rule; find x.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, rules=None) -> a question dict (contracts.py)

Two parallel lines (arrow marks) and a line crossing them at P (top)
and Q (bottom). Two of the eight angles carry expressions in x, related
by one rule:

    corresponding   same position at P and Q: equal (an F)
    alternate       between the lines, opposite sides: equal (a Z)
    co-interior     between the lines, same side: add up to 180 (a C)
    vertical        vertically opposite at one point: equal (an X)
    line            next to each other on a straight line: add up to 180

The figure is drawn to scale (the crossing angle is real), so equal
angles look equal. The script: the figure with the two angles; trace
(the F, Z or C drawn over the lines, the X for vertically opposite, the
straight line for angles on a line; the two arcs lit, the rule named);
the board: 3x + 20 = 5x - 10, or 3x + 20 + 2x + 10 = 180.

Beyond contracts.py, a question has:
    points     0, 1 the top line's ends; 2, 3 the bottom line's; 4, 5 the
               crossing line's ends; 6 P; 7 Q
    open       True (lines, no fill)
    parallel   the two line ids, for arrow marks
    angles     the two shown: {id, at, rays: [point, point], pieces...}
    rule       the rule's name
"""
import html
import math

from . import lengths

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (300, 200)
PAD = (40, 30)
CROSSING = range(48, 76)                  # degrees: the acute angle the crossing line makes
X_VALUES = range(5, 26)
COEFFICIENTS = (1, 2, 3, 4, 5)

# ---- Rules (do not tune) ---------------------------------------------------
RULES = ('corresponding', 'alternate', 'co-interior', 'vertical', 'line')
EQUAL = ('corresponding', 'alternate', 'vertical')
POSITIONS = ('ur', 'ul', 'dl', 'dr')
CAPTIONS = {
    'corresponding': 'Corresponding angles are equal: an F shape',
    'alternate': 'Alternate angles are equal: a Z shape',
    'co-interior': 'Co-interior angles add up to 180°: a C shape',
    'vertical': 'Vertically opposite angles are equal',
    'line': 'Angles on a straight line add up to 180°',
}
# The point each ray of an angle runs to: (corner, position) -> (horizontal, vertical).
RAYS = {'P': {'r': 1, 'l': 0, 'u': 4, 'd': 7}, 'Q': {'r': 3, 'l': 2, 'u': 6, 'd': 5}}
CORNER = {'P': 6, 'Q': 7}


def pairs(rule):
    if rule == 'corresponding':
        return [(('P', pos), ('Q', pos)) for pos in POSITIONS]
    if rule == 'alternate':
        return [(('P', 'dl'), ('Q', 'ur')), (('P', 'dr'), ('Q', 'ul'))]
    if rule == 'co-interior':
        return [(('P', 'dl'), ('Q', 'ul')), (('P', 'dr'), ('Q', 'ur'))]
    if rule == 'vertical':
        return [((at, 'ur'), (at, 'dl')) for at in 'PQ'] + [((at, 'ul'), (at, 'dr')) for at in 'PQ']
    return [((at, a), (at, b)) for at in 'PQ' for a, b in (('ur', 'ul'), ('ul', 'dl'), ('dl', 'dr'), ('dr', 'ur'))]


def question(rng, rules=None):
    rules = rules or RULES
    rule = rng.choice(rules)
    if rule not in RULES:
        raise ValueError('No parallel lines rule %r; try %s' % (rule, ', '.join(RULES)))
    crossing = rng.choice(CROSSING)
    lean = rng.choice((1, -1))            # the crossing line leans right or left going up
    points = layout(crossing, lean)
    first, second = rng.choice(pairs(rule))
    if rng.random() < 0.5:
        first, second = second, first
    values = [angle_value(points, at, pos) for at, pos in (first, second)]
    x, expressions = pick(rng, values, rule in EQUAL)
    angles = []
    for index, ((at, pos), expression) in enumerate(zip((first, second), expressions)):
        angles.append({'id': 'a%d' % (index + 1), 'at': CORNER[at],
                       'rays': [RAYS[at][pos[0]], RAYS[at][pos[1]]],
                       'length': expression, 'text': lengths.text(expression),
                       'pieces': lengths.pieces(expression), 'given': True, 'from': None})
    texts = [angle['text'] for angle in angles]
    equation = ('%s = %s' % tuple(texts)) if rule in EQUAL else '%s + %s = 180' % tuple(texts)
    return {
        'id': 'parallel.%s' % rule,
        'topic': 'parallel',
        'rule': rule,
        'open': True,
        'points': points,
        'sides': [side('top', 0, 1), side('bottom', 2, 3), side('crossing', 4, 5)],
        'parallel': ['top', 'bottom'],
        'pad': list(PAD),
        'angles': angles,
        'statement': 'Find the value of %s.' % maths('x'),
        'answer': x,
        'script': [
            {'kind': 'figure'},
            {'kind': 'trace', 'lines': trace(rule, first, second), 'items': ['a1', 'a2'],
             'caption': CAPTIONS[rule]},
            {'kind': 'board', 'caption': 'Solve for %s' % maths('x')},
        ],
        'board': {'kind': 'algebra', 'equation': equation, 'letters': 'x'},
    }


def layout(crossing, lean):
    """The eight points, fitted: two horizontal lines, the crossing line
    through P (top) and Q (bottom) at the crossing angle."""
    width, height, beyond = 3.0, 1.3, 0.55
    theta = math.radians(crossing)
    up = (lean * math.cos(theta), -math.sin(theta))          # along the crossing line, upward
    run = height / math.sin(theta)                            # P to Q along the crossing line
    p = (width / 2 + lean * height / math.tan(theta) / 2, 0.0)
    q = (p[0] - up[0] * run, p[1] - up[1] * run)
    top = (p[0] + up[0] * beyond, p[1] + up[1] * beyond)
    bottom = (q[0] - up[0] * beyond, q[1] - up[1] * beyond)
    return fit([[0, 0], [width, 0], [0, height], [width, height], list(top), list(bottom), list(p), list(q)])


def angle_value(points, at, pos):
    """The angle (whole degrees) between the two rays of a position."""
    v = points[CORNER[at]]
    a, b = points[RAYS[at][pos[0]]], points[RAYS[at][pos[1]]]
    u1 = (a[0] - v[0], a[1] - v[1])
    u2 = (b[0] - v[0], b[1] - v[1])
    cos = (u1[0] * u2[0] + u1[1] * u2[1]) / (math.hypot(*u1) * math.hypot(*u2))
    return round(math.degrees(math.acos(max(-1.0, min(1.0, cos)))))


def pick(rng, values, equal):
    """x and an expression for each angle worth its value at x; equal
    angles get different numbers of x, so x does not cancel."""
    while True:
        x = rng.choice(X_VALUES)
        a, b = rng.choice(COEFFICIENTS), rng.choice(COEFFICIENTS)
        if equal and a == b:
            continue
        constants = [values[0] - a * x, values[1] - b * x]
        if all(constant >= 0 for constant in constants):
            return x, [lengths.make(a, constants[0]), lengths.make(b, constants[1])]


def trace(rule, first, second):
    """The shape drawn over the lines: lists of point indices. A position
    is vertical then horizontal: 'dr' is down and right."""
    (at1, pos1), (at2, pos2) = first, second
    if rule == 'vertical':                 # an X: both lines through the point
        across = (0, 1) if at1 == 'P' else (2, 3)
        return [list(across), [4, 5]]
    if rule == 'line':                     # the straight line the two angles share
        if pos1[0] == pos2[0]:             # both above or both below: the parallel line
            return [[0, 1] if at1 == 'P' else [2, 3]]
        return [[4, 5]]                    # both left or both right: the crossing line
    p_pos, q_pos = (pos1, pos2) if at1 == 'P' else (pos2, pos1)
    h_p, h_q = RAYS['P'][p_pos[1]], RAYS['Q'][q_pos[1]]
    if rule == 'corresponding':
        if p_pos[0] == 'u':
            return [[h_q, CORNER['Q'], 4], [h_p, CORNER['P']]]
        return [[h_p, CORNER['P'], 5], [h_q, CORNER['Q']]]
    return [[h_p, CORNER['P'], CORNER['Q'], h_q]]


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
