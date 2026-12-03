"""Question sets: generators with levels, the unit new work is designed in.

Role: contracts, run · Part of: touchmaths · Pure

    sets.make('perimeter', 2, rng)   a checked question, set and level added
    sets.make('formulas', None, rng) any level
    sets.choices()                   [(set id, title, [(level, label)])] for pickers

A set is a title and levels, each a label and make(rng) -> question.
Adding a set: write its generator (a pure module that makes questions in
the contracts.py shape, script included) and add an entry to SETS. No
JavaScript, unless it needs a step kind the stage does not have yet.
"""
from . import (angles, contracts, facts, formulas, nonright, parallel, perimeter, polygons, pythagoras, sequences,
               trig, two_triangles)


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


def formula_level(keys, setup):
    return lambda rng: formulas.question(rng, rng.choice(keys), setup)


# ---- Settings (editable) --------------------------------------------------
SETS = {
    'perimeter': {
        'title': 'Perimeter',
        'levels': [
            (1, 'Rectangle, find x', perimeter_level('rectangle', 'find_x')),
            (2, 'L-shape, find x', perimeter_level('l_shape', 'find_x')),
            (3, 'Rectangle, x in terms of y', perimeter_level('rectangle', 'in_terms')),
            (4, 'L-shape, x in terms of y', perimeter_level('l_shape', 'in_terms')),
        ],
    },
    'angles': {
        'title': 'Angles',
        'levels': [
            (1, 'Triangle, kind numbers', angle_level('triangle', True)),
            (2, 'Triangle', angle_level('triangle', False)),
            (3, 'Quadrilateral, kind numbers', angle_level('quadrilateral', True)),
            (4, 'Quadrilateral', angle_level('quadrilateral', False)),
        ],
    },
    'facts': {
        'title': 'Angle facts',
        'levels': [
            (1, 'On a straight line', facts_level('line')),
            (2, 'Around a point', facts_level('point')),
            (3, 'Isosceles triangles', facts_level('isosceles')),
            (4, 'Any of them', facts_level(*facts.FACTS)),
        ],
    },
    'parallel': {
        'title': 'Parallel lines',
        'levels': [
            (1, 'Corresponding and alternate angles', parallel_level('corresponding', 'alternate')),
            (2, 'Co-interior angles', parallel_level('co-interior')),
            (3, 'Vertically opposite and on a line', parallel_level('vertical', 'line')),
            (4, 'Any rule', parallel_level(*parallel.RULES)),
        ],
    },
    'polygons': {
        'title': 'Polygons',
        'levels': [
            (1, 'The sum of the interior angles', polygon_level('sum')),
            (2, 'Find x: angles of a pentagon or hexagon', polygon_level('missing')),
            (3, 'Sides from the exterior angle', polygon_level('exterior')),
            (4, 'Sides from the interior angle', polygon_level('interior')),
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
            (2, 'Work it out: any formula', formula_level(formulas.KEYS, 'evaluate')),
            (3, 'Find a letter', formula_level(('area', 'ohm', 'perimeter', 'suvat', 'line'), 'find')),
            (4, 'Find a letter: fractions', formula_level(('speed', 'triangle'), 'find')),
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
}
ORDER = ('perimeter', 'angles', 'facts', 'parallel', 'polygons', 'pythagoras', 'trig', 'formulas', 'sequences')


def choices():
    return [(set_id, SETS[set_id]['title'], [(level, label) for level, label, _ in SETS[set_id]['levels']])
            for set_id in ORDER]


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
    question['set'] = set_id
    question['level'] = level
    return contracts.check(question)
