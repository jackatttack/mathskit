"""Two right-angled triangles sharing a side: Pythagoras twice.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, find='out') -> a question dict (contracts.py)

A triangle ABC with its height BD dropped onto AC: two right-angled
triangles, ABD on the left and BDC on the right, sharing BD. The left one
has two sides given, so BD comes first; its answer is carried onto the
figure and becomes a chip for the right triangle.

find:
    out     the right triangle's hypotenuse BC (given DC)
    in      the right triangle's base DC (given BC)
    either  one of the two

Both triangles come from pythagoras.TRIPLES with a leg in common, so
every length is whole. Pythagoras levels 5 and 6 (sets.py). On each board the sides are a, b, c (b is BD both
times), in the Pythagoras colours.

The script: the figure; the left triangle named; its formula dropping
onto the first board with its chips; solve (the stage waits for the
board); carry (the answer flies onto BD); the right triangle named; the
formula dropping onto the second board with its chips.

Beyond contracts.py, a question has:
    points       A, B, C, D: [x, y], y down, clockwise
    right_marks  the two right angles at D
    sides        AB, BC, CD, DA and BD (inside the shape)
    chips        each with its board (1, 2) and key (the label it flies from)
"""
import html

from . import pythagoras, sketch, teach

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (300, 210)
PAD = (44, 36)            # room round the shape for its labels (short numbers)

# ---- Rules (do not tune) ---------------------------------------------------
FINDS = ('out', 'in', 'either')
COLOURS = pythagoras.COLOURS
FORMULA = pythagoras.FORMULA
TONES = {'a': 1, 'b': 2, 'c': 3}
# Sides: id, corners. A 0, B 1, C 2, D 3.
SIDES = (('ab', 0, 1), ('bc', 1, 2), ('cd', 2, 3), ('da', 3, 0), ('bd', 1, 3))


def pairs():
    """(left (AD, BD, AB), right (DC, BD, BC)) for every two triples with a
    leg in common (each leg may be BD)."""
    found = []
    for first in pythagoras.TRIPLES:
        for second in pythagoras.TRIPLES:
            for shared in set(first[:2]) & set(second[:2]):
                left = (first[0] + first[1] - shared, shared, first[2])
                right = (second[0] + second[1] - shared, shared, second[2])
                found.append((left, right))
    return found


def question(rng, find='out'):
    if find not in FINDS:
        raise ValueError('No two-triangle question to find %r; try %s' % (find, ' or '.join(FINDS)))
    if find == 'either':
        find = rng.choice(('out', 'in'))
    (ad, bd, ab), (dc, _, bc) = rng.choice(pairs())
    # Sketched (sketch.py): each base against the height BD, held in proportion.
    left, right = sketch.ratio(ad, bd), sketch.ratio(dc, bd)
    points = fit([[0, 1], [left, 0], [left + right, 1], [left, 1]])
    # The lengths shown at the start; BD comes from the first board.
    shown = {'ab': ab, 'da': ad, 'bd': None,
             'cd': dc if find == 'out' else 'x', 'bc': 'x' if find == 'out' else bc}
    keys = {'ab': 'c1', 'da': 'a1', 'cd': 'a2', 'bc': 'c2'}
    sides = []
    for side_id, a, b in SIDES:
        value = shown[side_id]
        if value is None:
            pieces, chip = [{'tex': '?', 'family': ''}], None
        elif value == 'x':
            pieces, chip = [{'tex': 'x', 'family': 'x1'}], None
        else:
            pieces, chip = [{'tex': str(value), 'family': ''}], keys[side_id]
        sides.append({'id': side_id, 'a': a, 'b': b, 'length': {}, 'text': str(value or ''),
                      'pieces': pieces, 'given': value is not None, 'from': None, 'chip': chip})
    second = [{'letter': 'b', 'n': bd, 'd': 1, 'tex': str(bd), 'board': 2, 'key': 'b2'}]
    if find == 'out':
        second.append({'letter': 'a', 'n': dc, 'd': 1, 'tex': str(dc), 'board': 2, 'key': 'a2'})
        target, answer = 'c', bc
    else:
        second.append({'letter': 'c', 'n': bc, 'd': 1, 'tex': str(bc), 'board': 2, 'key': 'c2'})
        target, answer = 'a', dc
    board = {'kind': 'algebra', 'equation': FORMULA, 'letters': 'abc', 'colours': dict(COLOURS),
             'positive': True}
    return {
        'id': 'two_triangles.%s' % find,
        'topic': 'pythagoras',
        'points': points,
        'right_marks': [[3, 1, 0], [3, 1, 2]],
        'pad': list(PAD),
        'sides': sides,
        'chips': [{'letter': 'a', 'n': ad, 'd': 1, 'tex': str(ad), 'board': 1, 'key': 'a1'},
                  {'letter': 'c', 'n': ab, 'd': 1, 'tex': str(ab), 'board': 1, 'key': 'c1'}] + second,
        'colours': dict(COLOURS),
        'target': target,
        'statement': ('<span data-tex="%s" data-tm-formula></span><br>Find the length of the side marked %s.<br>%s'
                      % (html.escape(pythagoras.coloured(FORMULA), quote=True), maths('x'), sketch.NOTE)),
        'answer': answer,
        'script': [
            {'kind': 'figure'},
            {'kind': 'name', 'names': names({'da': 'a', 'bd': 'b', 'ab': 'c'}), 'ask': teach.side_asks({'da': 'a', 'bd': 'b', 'ab': 'c'}, ('c',)),
             'caption': 'The left triangle first: two of its sides are known'},
            {'kind': 'drop', 'from': 'formula', 'board': dict(board),
             'caption': 'Drag %s and %s onto %s and %s' % (ad, ab, tone('a'), tone('c'))},
            {'kind': 'chips', 'of': 1},
            {'kind': 'solve', 'answer': str(bd), 'caption': 'Find %s, the side the triangles share' % tone('b')},
            {'kind': 'carry', 'side': 'bd', 'key': 'b2', 'tex': str(bd),
             'caption': '%s = %s is a side of the right triangle too' % (tone('b'), bd)},
            {'kind': 'name', 'names': names({'cd': 'a', 'bd': 'b', 'bc': 'c'}), 'ask': teach.side_asks({'cd': 'a', 'bd': 'b', 'bc': 'c'}, ('c',)),
             'caption': 'Now the right triangle'},
            {'kind': 'drop', 'from': 'formula', 'board': dict(board),
             'caption': 'Drag the lengths onto their letters'},
            {'kind': 'chips', 'of': 2},
        ],
        'board': board,
    }


def names(letters):
    return {side_id: {'name': letter, 'tone': TONES[letter]} for side_id, letter in letters.items()}


def tone(letter):
    return '<span class="tm-tone-%d">%s</span>' % (TONES[letter], letter)


def fit(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    width, height = (max(xs) - min(xs)) or 1, (max(ys) - min(ys)) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round((px - min(xs)) * scale, 1), round((py - min(ys)) * scale, 1)] for px, py in points]


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
