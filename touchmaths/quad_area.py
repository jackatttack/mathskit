"""Area and quadratics: shape areas with algebraic sides that lead to a quadratic.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind) -> a question dict (contracts.py)

Kinds (levels in sets.py):
    rect_simple    rectangle with sides x and x + a, area A -> x(x + a) = A
    rect_pair      rectangle with sides x + a and x + b, area A -> (x + a)(x + b) = A
    rect_minus     rectangle with a minus sign in a side -> (x + a)(x - b) = A or x(x - b) = A
    triangle       triangle with base x + a and height x, area A -> x(x + a)/2 = A

Every question picks a positive integer x first so both drawn sides are
strictly positive, builds the area A, and checks that the quadratic has two
distinct integer roots (one positive, one rejected because lengths > 0).
The equation is hidden until the student answers the setup ask (teach.py),
then drops onto an algebrakit board to expand, rearrange to = 0, factorise,
and split into two roots.
"""
import html

from . import lengths, shapes, sketch, solving

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (260, 175)
PAD = (74, 46)
UNIT = 'cm'
TRIES = 400

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('rect_simple', 'rect_pair', 'rect_minus', 'triangle')


def question(rng, kind):
    if kind not in MAKERS:
        raise ValueError('No quad_area kind %r; try one of %s' % (kind, ', '.join(KINDS)))
    for _ in range(TRIES):
        made = MAKERS[kind](rng)
        if made is not None:
            return made
    raise solving.NoQuestion('%s: no quadratic area question in %d tries' % (kind, TRIES))


def linear_side(a):
    """(length dict, text, pieces) for x + a (or x when a == 0)."""
    length = {'x': 1} if a == 0 else {'x': 1, '': a}
    text = 'x' if a == 0 else ('x + %d' % a if a > 0 else 'x - %d' % -a)
    return length, text, lengths.pieces(length)


def factor_str(a):
    """'(x + 3)' or 'x' when a == 0."""
    if a == 0:
        return 'x'
    return '(x + %d)' % a if a > 0 else '(x - %d)' % -a


def labelled_side(side_id, a, b, offset=None, dashed=False):
    if offset is None:
        return {'id': side_id, 'a': a, 'b': b, 'length': {}, 'text': '', 'pieces': [],
                'given': False, 'from': None, 'chip': None, 'dashed': dashed}
    length, text, pieces = linear_side(offset)
    made = {'id': side_id, 'a': a, 'b': b, 'length': length, 'text': text, 'pieces': pieces,
            'given': True, 'from': None, 'chip': None}
    if dashed:
        made['dashed'] = True
    return made


def rect_question(kind, x, a, b, area, roots):
    """Build a rectangle question with width x + b and height x + a."""
    w, h = x + b, x + a
    tall = sketch.ratio(h, w)
    points = shapes.fit([[0, 0], [1, 0], [1, tall], [0, tall]])
    # Clockwise: top (0->1), right (1->2), bottom (2->3), left (3->0)
    sides = [
        labelled_side('top', 0, 1, b),
        labelled_side('right', 1, 2, a),
        labelled_side('bottom', 2, 3),
        labelled_side('left', 3, 0),
    ]
    if a == 0:
        equation = 'x%s = %d' % (factor_str(b), area)
    elif b == 0:
        equation = 'x%s = %d' % (factor_str(a), area)
    else:
        equation = '%s%s = %d' % (factor_str(a), factor_str(b), area)
    return built(
        kind=kind, shape='rectangle', points=points, sides=sides,
        equation=equation, area=area, x=x, roots=roots,
        side_a=a, side_b=b, outline=[0, 1, 2, 3],
        caption='Expand, rearrange to = 0, then factorise (lengths must be positive)',
    )


def rect_simple(rng):
    x = rng.randint(2, 9)
    b = rng.randint(1, 8)
    area = x * (x + b)
    r2 = -(x + b)
    if area > 90 or r2 == x or abs(r2) > 12:
        return None
    return rect_question('rect_simple', x, 0, b, area, (r2, x))


def rect_pair(rng):
    x = rng.randint(2, 8)
    a = rng.randint(1, 5)
    b = rng.randint(a + 1, 7)
    area = (x + a) * (x + b)
    r2 = -(x + a + b)
    if area > 96 or r2 == x or abs(r2) > 12:
        return None
    return rect_question('rect_pair', x, a, b, area, (r2, x))


def rect_minus(rng):
    x = rng.randint(4, 10)
    if rng.random() < 0.45:
        a = 0
        b = -rng.randint(1, min(6, x - 2))
    else:
        a = rng.randint(1, 6)
        b = -rng.randint(1, min(5, x - 2))
        if a + b == 0:
            return None
    w, h = x + b, x + a
    if w < 2 or h < 2:
        return None
    area = w * h
    r2 = -(x + a + b)
    if area > 96 or r2 >= 0 or r2 == x or abs(r2) > 12:
        return None
    return rect_question('rect_minus', x, a, b, area, (r2, x))


def triangle(rng):
    x = rng.randint(2, 9)
    b = rng.randint(1, 8)
    if (x * (x + b)) % 2 != 0:
        return None
    area = (x * (x + b)) // 2
    r2 = -(x + b)
    if area > 60 or r2 == x or abs(r2) > 12:
        return None
    base, height = x + b, x
    tall = sketch.ratio(height, base)
    lean = rng.uniform(0.28, 0.72)
    points = shapes.fit([[0, 0], [1, 0], [lean, -tall], [lean, 0]])
    sides = [
        labelled_side('base', 1, 0, b),
        labelled_side('right', 1, 2),
        labelled_side('left', 2, 0),
        labelled_side('height', 2, 3, 0, dashed=True),
    ]
    equation = 'x%s/2 = %d' % (factor_str(b), area)
    return built(
        kind='triangle', shape='triangle', points=points, sides=sides,
        equation=equation, area=area, x=x, roots=(r2, x),
        side_a=0, side_b=b, outline=[0, 1, 2], right_marks=[[3, 1, 2]],
        caption='Clear the /2, expand, rearrange to = 0, then factorise',
    )


def built(kind, shape, points, sides, equation, area, x, roots, side_a, side_b,
          outline, caption, right_marks=None):
    eq_tex = solving.tex_of(equation)
    statement = (
        '<span data-tex="%s" data-tm-equation></span><br>'
        'The area of this %s is <span data-tex="%d"></span> %s². Find <span data-tex="x"></span>.'
        '<br>%s' % (
            html.escape('\\displaystyle ' + eq_tex, quote=True),
            shape, area, UNIT, sketch.NOTE,
        )
    )
    question = {
        'id': 'quad_area.%s' % kind,
        'topic': 'quad_area',
        'kind': kind,
        'shape': shape,
        'points': points,
        'sides': sides,
        'pad': list(PAD),
        'outline': outline,
        'target': 'x',
        'colours': {},
        'area': area,
        'side_a': side_a,
        'side_b': side_b,
        'positive_x': x,
        'equation_tex': eq_tex,
        'statement': statement,
        'answer': None,
        'exact': ' or '.join(str(root) for root in sorted(set(roots))),
        'script': [
            {'kind': 'figure'},
            {'kind': 'drop', 'from': 'equation', 'caption': caption},
        ],
        'board': {'kind': 'algebra', 'equation': equation, 'letters': 'x'},
    }
    if right_marks:
        question['right_marks'] = right_marks
    return question


MAKERS = {
    'rect_simple': rect_simple,
    'rect_pair': rect_pair,
    'rect_minus': rect_minus,
    'triangle': triangle,
}
