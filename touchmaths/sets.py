"""Question sets: generators with levels, the unit new work is designed in.

Role: contracts, run · Part of: touchmaths · Pure

    sets.make('perimeter', 2, rng)   a checked question, set and level added
    sets.make('formulas', None, rng) any level
    sets.choices()                   [(set id, title, [(level, label)])] for pickers

A set is a title and levels, each a label and make(rng) -> question.
make() then adds the set's teaching moments (teach.py) and its phases,
solve and check (phases.py), the same for every set.
Adding a set: write its generator (a pure module that makes questions in
the contracts.py shape, script included) and add an entry to SETS. No
JavaScript, unless it needs a step kind the stage does not have yet.
"""
from . import (angles, contracts, facts, formulas, number_bench, quad_area, shapes, nonright, parallel, perimeter,
               phases, polygons, pythagoras, quadratics, sequences, solving, subject, teach, trig, two_triangles,
               variety)


def perimeter_level(shape, setup):
    return lambda rng: perimeter.question(rng, shape, setup)


def angle_level(shape, easy):
    return lambda rng: angles.question(rng, shape, easy)


def pythagoras_level(find, basic):
    return lambda rng: pythagoras.question(rng, find, basic)


def facts_level(*kinds):
    return lambda rng: facts.question(rng, rng.choice(kinds))


def parallel_level(*rules):
    return lambda rng: parallel.question(rng, rules)


def polygon_level(kind):
    return lambda rng: polygons.question(rng, kind)


def two_level(find):
    return lambda rng: two_triangles.question(rng, find)


def trig_level(find):
    return lambda rng: trig.question(rng, find)


def nonright_level(kind):
    return lambda rng: nonright.question(rng, kind)


def sequence_level(kind):
    return lambda rng: sequences.question(rng, kind)


def number_level(kind):
    return lambda rng: number_bench.question(rng, kind)


def shape_level(*kinds):
    return lambda rng: shapes.question(rng, rng.choice(kinds))


def solving_level(kind):
    return lambda rng: solving.question(rng, kind)


def subject_level(kind):
    return lambda rng: subject.question(rng, kind)


def quadratic_level(kind):
    return lambda rng: quadratics.question(rng, kind)


def quad_area_level(kind):
    return lambda rng: quad_area.question(rng, kind)


def formula_level(keys, setup):
    return lambda rng: formulas.question(rng, rng.choice(keys), setup)


def negative_formula_level(setup, tries=60):
    """A formula with a negative number to put in (v = u + at slowing down, y = mx + c)."""
    def make(rng):
        for _ in range(tries):
            question = formulas.question(rng, rng.choice(formulas.NEGATIVE_KEYS), setup)
            if any(chip['n'] < 0 for chip in question['chips']):
                return question
        raise ValueError('no negative formula question in %d tries' % tries)
    return make


def harder_level(make):
    """A level's maker made harder: brackets to expand, minus signs, any letter (variety.py)."""
    return lambda rng: variety.harder(make, rng)


def numbers_level(make):
    """Number focused: one length in x, the rest numbers (variety.py)."""
    return variety.dressed(make, numbers=True)


def negatives_level(make):
    """Minus signs in the lengths: 90 - x, 3x - 20 (variety.py)."""
    return variety.dressed(make, negatives=True)


# The same three rungs on every set in x (2026-12-04: mostly numbers,
# negatives and brackets; fractions and decimals wait for numberkit).
NUMBERS = 'Numbers: one x, the rest numbers'
NEGATIVES = 'Negatives: minus signs'
HARDER = 'Harder: brackets to expand, negatives, any letter'


# ---- Settings (editable) --------------------------------------------------
SETS = {
    'perimeter': {
        'title': 'Perimeter',
        'levels': [
            (1, NUMBERS, numbers_level(perimeter_level(None, 'find_x'))),
            (2, 'Rectangle, find x', perimeter_level('rectangle', 'find_x')),
            (3, 'L-shape, find x', perimeter_level('l_shape', 'find_x')),
            (4, 'Rectangle, x in terms of y', perimeter_level('rectangle', 'in_terms')),
            (5, 'L-shape, x in terms of y', perimeter_level('l_shape', 'in_terms')),
            (6, NEGATIVES, negatives_level(perimeter_level(None, 'find_x'))),
            (7, HARDER, harder_level(perimeter_level(None, 'find_x'))),
        ],
    },
    'angles': {
        'title': 'Angles',
        'levels': [
            (1, NUMBERS, numbers_level(angle_level(None, False))),
            (2, 'Triangle, kind numbers', angle_level('triangle', True)),
            (3, 'Triangle', angle_level('triangle', False)),
            (4, 'Quadrilateral, kind numbers', angle_level('quadrilateral', True)),
            (5, 'Quadrilateral', angle_level('quadrilateral', False)),
            (6, NEGATIVES, negatives_level(angle_level(None, False))),
            (7, HARDER, harder_level(angle_level(None, False))),
        ],
    },
    'facts': {
        'title': 'Angle facts',
        'levels': [
            (1, NUMBERS, numbers_level(facts_level(*facts.FACTS))),
            (2, 'On a straight line', facts_level('line')),
            (3, 'Around a point', facts_level('point')),
            (4, 'Isosceles triangles', facts_level('isosceles')),
            (5, 'Any of them', facts_level(*facts.FACTS)),
            (6, NEGATIVES, negatives_level(facts_level(*facts.FACTS))),
            (7, HARDER, harder_level(facts_level(*facts.FACTS))),
        ],
    },
    'parallel': {
        'title': 'Parallel lines',
        'levels': [
            (1, NUMBERS, numbers_level(parallel_level(*parallel.RULES))),
            (2, 'Corresponding and alternate angles', parallel_level('corresponding', 'alternate')),
            (3, 'Co-interior angles', parallel_level('co-interior')),
            (4, 'Vertically opposite and on a line', parallel_level('vertical', 'line')),
            (5, 'Any rule', parallel_level(*parallel.RULES)),
            (6, NEGATIVES, negatives_level(parallel_level(*parallel.RULES))),
            (7, HARDER, harder_level(parallel_level(*parallel.RULES))),
        ],
    },
    'polygons': {
        'title': 'Polygons',
        'levels': [
            (1, 'The sum of the interior angles', polygon_level('sum')),
            (2, 'Find x, numbers: one x, the rest numbers', numbers_level(polygon_level('missing'))),
            (3, 'Find x: angles of a pentagon or hexagon', polygon_level('missing')),
            (4, 'Sides from the exterior angle', polygon_level('exterior')),
            (5, 'Sides from the interior angle', polygon_level('interior')),
            (6, 'Find x, negatives: minus signs', negatives_level(polygon_level('missing'))),
            (7, 'Find x, harder: brackets to expand, negatives, any letter', harder_level(polygon_level('missing'))),
        ],
    },
    'pythagoras': {
        'title': 'Pythagoras',
        'levels': [
            (1, 'Find the hypotenuse', pythagoras_level('hypotenuse', True)),
            (2, 'Find the hypotenuse: any triple', pythagoras_level('hypotenuse', False)),
            (3, 'Find a shorter side', pythagoras_level('shorter', True)),
            (4, 'Find a shorter side: any triple', pythagoras_level('shorter', False)),
            (5, 'Two triangles: the shared side, then a hypotenuse', two_level('out')),
            (6, 'Two triangles: the shared side, then a shorter side', two_level('in')),
        ],
    },
    'trig': {
        'title': 'Trigonometry',
        'levels': [
            (1, 'Find a side on top: sin 30\u00b0, cos 60\u00b0, tan 45\u00b0', trig_level('top')),
            (2, 'Find a side underneath', trig_level('under')),
            (3, 'Find a side: either', trig_level('either')),
            (4, 'Cosine rule: the side across from 60\u00b0', nonright_level('cosine60')),
            (5, 'Cosine rule: the side across from 120\u00b0', nonright_level('cosine120')),
            (6, 'Area: \u00bdab sin C', nonright_level('area')),
            (7, 'Area: find a side', nonright_level('area_side')),
        ],
    },
    'formulas': {
        'title': 'Formulas',
        'levels': [
            (1, 'Work it out: simpler', formula_level(('area', 'ohm', 'perimeter'), 'evaluate')),
            (2, 'Work it out: any formula', formula_level(formulas.PLAIN_KEYS, 'evaluate')),
            (3, 'Find a letter', formula_level(('area', 'ohm', 'perimeter', 'suvat', 'line'), 'find')),
            (4, 'Find a letter: fractions', formula_level(('speed', 'triangle'), 'find')),
            (5, 'Negatives: work it out', negative_formula_level('evaluate')),
            (6, 'Negatives: find a letter', negative_formula_level('find')),
            (7, 'Brackets: work it out', formula_level(formulas.BRACKET_KEYS, 'evaluate')),
            (8, 'Brackets: find a letter', formula_level(formulas.BRACKET_KEYS, 'find')),
        ],
    },
    'equations': {
        'title': 'Solving equations',
        'levels': [
            (1, 'Linear: ax + b = c', solving_level('linear')),
            (2, 'x on both sides', solving_level('both_sides')),
            (3, 'Brackets', solving_level('brackets')),
            (4, 'One fraction: x/3 + 2 = 5', solving_level('one_fraction')),
            (5, 'Fraction equals fraction', solving_level('fraction_eq')),
            (6, 'Two fractions: x/3 + (x - 3)/2 = 5', solving_level('two_fraction')),
            (7, 'x underneath: 12/(x + 1) = 4', solving_level('under')),
            (8, 'x underneath, and a fraction: 2/(4 - x) - 3/7 = 5', solving_level('under_plus')),
        ],
    },
    'subject': {
        'title': 'Changing the subject',
        'levels': [
            (1, 'One or two steps: v = u + at for t', subject_level('steps')),
            (2, 'Fractions and brackets: A = bh/2 for h', subject_level('fractions')),
            (3, 'The subject twice: factorise it out', subject_level('twice')),
            (4, 'The subject in a bottom: y = (x + a)/(x + b)', subject_level('bottom')),
            (5, 'Square-root answers: A = \u03c0r\u00b2 for r', subject_level('root')),
            (6, 'Inside a root: T = 2\u03c0\u221a(l/g) for l', subject_level('inside')),
        ],
    },
    'quadratics': {
        'title': 'Quadratics',
        'levels': [
            (1, 'Factorise: x\u00b2 + 5x + 6 = 0', quadratic_level('positive')),
            (2, 'With negatives: x\u00b2 - 2x - 8 = 0', quadratic_level('negative')),
            (3, 'Take x out: x\u00b2 + 5x = 0', quadratic_level('take_out')),
            (4, 'Difference of two squares: x\u00b2 - 9 = 0', quadratic_level('squares')),
            (5, 'Rearrange first: x\u00b2 + 2x = 15', quadratic_level('rearrange')),
        ],
    },
    'shapes': {
        'title': 'Shapes and formulas',
        'levels': [
            (1, 'Triangle: the area', shape_level('triangle_area')),
            (2, 'Triangle: the height from the area', shape_level('triangle_height')),
            (3, 'Circles: area and circumference (in terms of \u03c0)', shape_level('circle_area', 'circumference')),
            (4, 'Semicircles (in terms of \u03c0)', shape_level('semicircle_area')),
            (5, 'Circle: the radius from the area', shape_level('circle_radius')),
            (6, 'Cuboid: the volume', shape_level('cuboid_volume')),
            (7, 'Cuboid: a length from the volume', shape_level('cuboid_length')),
            (8, 'Cylinder: the volume (in terms of \u03c0)', shape_level('cylinder_volume')),
        ],
    },
    'sequences': {
        'title': 'Sequences',
        'levels': [
            (1, 'The nth term: going up', sequence_level('up')),
            (2, 'The nth term: going down', sequence_level('down')),
            (3, 'The nth term, then a far term', sequence_level('term')),
            (4, 'The nth term, then which term a number is', sequence_level('which')),
        ],
    },
    'quad_area': {
        'title': 'Area and quadratics',
        'levels': [
            (1, 'Rectangle: x by x + a', quad_area_level('rect_simple')),
            (2, 'Rectangle: (x + a) by (x + b)', quad_area_level('rect_pair')),
            (3, 'Rectangle: with minus signs', quad_area_level('rect_minus')),
            (4, 'Triangle: ½bh = area', quad_area_level('triangle')),
        ],
    },
    'number': {
        'title': 'Number workbench',
        'levels': [
            (1, 'Free workbench: fractions, multiply, add, spawn', number_level('free')),
            (2, 'Fractions: match bottoms and add', number_level('fractions')),
            (3, 'Percentages in pieces (100% ↔ amount)', number_level('percentages')),
            (4, 'Ratios & sharing in parts', number_level('ratios')),
        ],
    },
}
SECTIONS = (
    ('Algebra', ('equations', 'subject', 'quadratics', 'formulas', 'sequences')),
    ('Geometry', ('perimeter', 'angles', 'facts', 'parallel', 'polygons', 'pythagoras', 'trig', 'shapes', 'quad_area')),
    ('Number', ('number',)),
)
ORDER = tuple(set_id for _, ids in SECTIONS for set_id in ids)


def choices():
    return [(set_id, SETS[set_id]['title'], [(level, label) for level, label, _ in SETS[set_id]['levels']])
            for set_id in ORDER]


def sectioned_choices():
    """[(section_title, [(set_id, title, [(level, label)])])] for Choose."""
    return [(section, [(set_id, SETS[set_id]['title'],
                        [(level, label) for level, label, _ in SETS[set_id]['levels']])
                       for set_id in ids])
            for section, ids in SECTIONS]


def make(set_id, level, rng):
    """A question from a set at a level (None: any level), checked."""
    if set_id not in SETS:
        raise ValueError('No question set %r; try one of %s' % (set_id, ', '.join(ORDER)))
    levels = SETS[set_id]['levels']
    if level is None:
        level = rng.choice(levels)[0]
    found = [entry for entry in levels if entry[0] == level]
    if not found:
        raise ValueError('%s has no level %r; levels %s' % (set_id, level, ', '.join(str(e[0]) for e in levels)))
    question = found[0][2](rng)
    # Every set the same way (docs/DESIGN_2026-12-03.txt): its teaching
    # moments asked, then phased, closed by a solve and a check.
    question = phases.shape(teach.asks(question))
    question['set'] = set_id
    question['level'] = level
    return contracts.check(question)
