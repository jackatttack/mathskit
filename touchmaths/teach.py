"""Teaching moments: questions the teacher puts to the student, set by set.

Role: clean · Part of: touchmaths/questions · Pure

    asks(question) -> the question with its ask steps added (a new dict)

The teacher drives the lesson; the student tells him. An ask step (contracts.py,
web/ask.js) shows a question with options; the teacher taps the student's answer,
a wrong one says why (its why), the right one shows the reveal, and
Forward reveals it without a pick (docs/DESIGN_2026-12-03.txt: ask ->
answer -> reveal; 2026-12-04: any option to give a teaching moment,
we do it).

Every teaching moment lives here, one function per topic, so a generator
only makes its question and this file decides what to ask about it. Each
ask goes before a step of the script (the step it gives away):

    perimeter   what a perimeter is, before the sides gather
    angles      what the angles add up to, before they gather
    facts       the fact (on a line, round a point, isosceles), before it shows
    parallel    which rule links the two angles, before it is traced
    polygons    how many triangles; what exterior angles add up to; an
                interior and an exterior angle together
    pythagoras, trig, cosine, area
                which rule, before the sides are named; the formula
                stays hidden until it is answered (an ask's show)
    sequences   what each term goes up by, before the hops show it
    formulas    which letter we are finding, before the formula drops
    equations   the first move (what comes off, gather the x terms, what a
                bracket does, how a fraction clears, how x leaves a bottom)
    subject     the first move for each kind of rearranging (undo last
                first, clear the fraction, factorise out, multiply out the
                bottom, square root, square both sides)
"""
import html

# ---- Settings (editable) --------------------------------------------------
RULES = {
    'pythagoras': 'Pythagoras',
    'soh': 'SOH CAH TOA',
    'cosine': 'The cosine rule',
    'area': '½ab sin C',
}
RULE_WHY = {
    'pythagoras': 'Pythagoras links the three sides of a right-angled triangle, with no angle in it.',
    'soh': 'SOH CAH TOA needs a right angle, and it links two sides with an angle.',
    'cosine': 'The cosine rule is for a triangle without a right angle: three sides and the angle between two.',
    'area': '½ab sin C is for an area.',
}
PARALLEL_WORDS = {
    'corresponding': 'Corresponding (F)',
    'alternate': 'Alternate (Z)',
    'co-interior': 'Co-interior (C)',
    'vertical': 'Vertically opposite',
    'line': 'On a straight line',
}
PARALLEL_WHY = {
    'corresponding': 'Corresponding angles sit in the same place at each crossing: an F.',
    'alternate': 'Alternate angles are on opposite sides, between the lines: a Z.',
    'co-interior': 'Co-interior angles are on the same side, between the lines: a C.',
    'vertical': 'Vertically opposite angles are across from each other where two lines cross.',
    'line': 'Angles on a straight line sit side by side on one line.',
}


def asks(question):
    """The question with its teaching moments added."""
    maker = BY_TOPIC.get(question['topic'])
    found = maker(question) if maker else []
    if not found:
        return question
    script = list(question['script'])
    statement = question['statement']
    for before, step in found:
        if step.get('show'):
            statement = hidden(statement, step['show'])
        at = next((index for index, existing in enumerate(script) if existing['kind'] == before), None)
        if at is None:
            continue
        script.insert(at, dict(step, kind='ask', phase='setup'))
    return dict(question, script=script, statement=statement)


def hidden(statement, name):
    """The statement with its data-tm-<name> part (the formula) hidden until
    the ask that names it is answered (2026-12-04: the area formula on
    show defeats asking which rule)."""
    marker = 'data-tm-%s' % name
    at = statement.find(marker)
    start = statement.rfind('<span', 0, at)
    if at < 0 or start < 0 or 'tm-later' in statement[start:at]:
        return statement
    return statement[:start] + '<span class="tm-later"' + statement[start + len('<span'):]


# ---- Topic by topic ---------------------------------------------------------

def perimeter(question):
    return [('gather', ask(
        'What is the perimeter of a shape?',
        [('sum', 'All the sides added up', None),
         ('area', 'Length × width', 'Length × width is the area: the space inside.'),
         ('longest', 'The longest side', 'The perimeter goes all the way round: every side counts.')],
        'sum', 'All the sides added up: the distance all the way round.'))]


def angles(question):
    shape = 'triangle' if question['total'] == 180 else 'quadrilateral'
    return [('gather', total_ask('What do the angles in a %s add up to?' % shape, question['total'],
                                 {90: 'A right angle is 90°, not a whole shape.',
                                  180: 'That is a triangle (or a straight line).',
                                  360: 'That is a quadrilateral (or a full turn).'}))]


def facts(question):
    kind = question['id'].split('.')[1]
    found = []
    if kind == 'isosceles':
        found.append(('copy', ask(
            'Which angles in an isosceles triangle are equal?',
            [('base', 'The two base angles', None),
             ('all', 'All three', 'All three equal is an equilateral triangle.'),
             ('none', 'None of them', 'The two equal sides make the two angles at their feet equal.')],
            'base', 'The two base angles: the ones at the ends of the side that is different.')))
    prompts = {'line': 'What do the angles on a straight line add up to?',
               'point': 'What do the angles round a point add up to?',
               'isosceles': 'What do the angles in a triangle add up to?'}
    found.append(('trace' if kind == 'line' else 'gather', total_ask(
        prompts[kind], question['total'],
        {90: 'That is one right angle.', 180: 'That is half a turn: a straight line, or a triangle.',
         360: 'That is a full turn: round a point.'})))
    return found


def parallel(question):
    rule = question['rule']
    return [('trace', ask(
        'Which rule links the two angles?',
        [(name, PARALLEL_WORDS[name], PARALLEL_WHY[name]) for name in PARALLEL_WORDS],
        rule, PARALLEL_WHY[rule]))]


def polygons(question):
    kind = question['id'].split('.')[1]
    n = len(question['sides'])
    if kind in ('sum', 'missing'):
        return [('split', ask(
            'Split from one corner: how many triangles does a %d-sided shape make?' % n,
            [(str(count), str(count), None) for count in (n - 3, n - 2, n - 1)],
            str(n - 2), '%d sides make %d triangles: always two fewer than the sides.' % (n, n - 2),
            wrong='From one corner you cannot draw to itself or its two neighbours.', show='formula'))]
    if kind == 'exterior':
        return [('board', total_ask('What do the exterior angles of a polygon add up to?', 360,
                                    {180: 'That is one interior and exterior angle together.',
                                     540: 'That is the interior angles of a pentagon.'}, choices=(180, 360, 540)))]
    return [('board', total_ask('What do an interior and an exterior angle add up to?', 180,
                                {90: 'Only when both are right angles.',
                                 360: 'That is all the exterior angles together.'}, choices=(90, 180, 360)))]


def rule_ask(right, among):
    """Which rule: the formula stays hidden until it is answered (show)."""
    options = [(name, RULES[name], RULE_WHY[name]) for name in among]
    return ask('Which rule do we need?', options, right, RULE_WHY[right], show='formula')


def pythagoras(question):
    return [('name', rule_ask('pythagoras', ('pythagoras', 'soh', 'cosine')))]


def trig(question):
    return [('name', rule_ask('soh', ('pythagoras', 'soh', 'cosine')))]


def cosine(question):
    return [('name', rule_ask('cosine', ('pythagoras', 'soh', 'cosine', 'area')))]


def area(question):
    return [('name', rule_ask('area', ('pythagoras', 'soh', 'cosine', 'area')))]


def sequences(question):
    terms = question['sequence']
    d = terms[1] - terms[0]
    options = [(str(d), signed(d), None), (str(-d), signed(-d), 'Look at which way the terms go: %s.'
                                            % ('up' if d > 0 else 'down')),
               ('first', str(terms[0]), 'That is the first term, not the jump between terms.')]
    if d + 1 not in (-d, terms[0]):
        options.append((str(d + 1), signed(d + 1), 'Count again: %s to %s.' % (terms[0], terms[1])))
    return [('hops', ask('What does each term go up by?', options, str(d),
                         'Each term goes %s by %d.' % ('up' if d > 0 else 'down', abs(d))))]


def formulas(question):
    target = question['target']
    letters = [letter for letter in question['board']['letters'] if letter != target]
    colours = question.get('colours') or {}
    options = [(target, coloured(target, colours), None)]
    options += [(letter, coloured(letter, colours), 'We are given %s: it has a number.' % letter)
                for letter in letters[:3]]
    return [('drop', ask('Which letter are we finding?', options, target,
                         'We find %s: it is the one without a number.' % coloured(target, colours)))]


# Which formula, per shape: (tex, why it is not this one). The first is right.
SHAPE_FORMULAS = {
    'triangle': [('A = \\frac{bh}{2}', None), ('A = bh', 'bh is the rectangle round the triangle: twice too big.'),
                 ('A = b + h', 'Adding two lengths gives a length, not an area.')],
    'circle_area': [('A = \\pi r^2', None), ('C = 2\\pi r', 'That is the distance round: the circumference.'),
                    ('A = 2\\pi r^2', 'Only one lot of \u03c0r\u00b2 fits in a circle.')],
    'circumference': [('C = 2\\pi r', None), ('A = \\pi r^2', 'That is the space inside: the area.'),
                      ('C = \\pi r', 'Round the circle is \u03c0 times the diameter: 2r, not r.')],
    'semicircle': [('A = \\frac{\\pi r^2}{2}', None), ('A = \\pi r^2', 'That is the whole circle: we have half.'),
                   ('A = 2\\pi r', 'That is a circumference, not an area.')],
    'cuboid': [('V = lwh', None), ('V = l + w + h', 'Adding lengths gives a length, not a volume.'),
               ('V = \\frac{lwh}{2}', 'Halving is for a triangle\'s area; a cuboid fills its whole box.')],
    'cylinder': [('V = \\pi r^2 h', None), ('V = 2\\pi r h', 'That is the curved surface: an area.'),
                 ('V = \\pi r^2', 'That is only the end circle: stack it up the height.')],
}
SHAPE_WHY = {
    'triangle': 'A triangle is half the rectangle round it: base times height, halved.',
    'circle_area': 'The area of a circle is \u03c0 times the radius squared.',
    'circumference': 'Round a circle is 2\u03c0 times the radius (\u03c0 times the diameter).',
    'semicircle': 'A semicircle is half a circle: \u03c0r\u00b2, halved.',
    'cuboid': 'A cuboid\'s volume is length times width times height.',
    'cylinder': 'A cylinder is its circle end, \u03c0r\u00b2, stacked up its height.',
}


def shapes(question):
    """Which formula (hidden until said), then the radius from a diameter."""
    key = question['formula_key']
    options = [('f%d' % index, maths(tex), why) for index, (tex, why) in enumerate(SHAPE_FORMULAS[key])]
    found = [('drop', ask('Which formula do we need?', options, 'f0', SHAPE_WHY[key], show='formula'))]
    diameter = question.get('radius_from')
    if diameter:
        r = diameter // 2
        found.append(('drop', ask(
            'The diameter is %d. What is the radius?' % diameter,
            [(str(r), str(r), None), (str(diameter), str(diameter), 'That is the diameter: all the way across.'),
             (str(diameter * 2), str(diameter * 2), 'The radius is shorter than the diameter, not longer.')],
            str(r), 'The radius is half the diameter: %d \u00f7 2 = %d.' % (diameter, r))))
    return found


# Naming sides by tapping them (figure.js name, ask). A role per side: the
# trig roles H, O, A, or Pythagoras' c (the hypotenuse) and a, b.
SIDE_PROMPTS = {'H': 'Tap the hypotenuse', 'c': 'Tap the hypotenuse',
                'O': 'Tap the side opposite {angle}', 'A': 'Tap the side adjacent to {angle}'}
SIDE_WHY = {'H': 'That is the hypotenuse: the longest side, across from the right angle.',
            'c': 'That is the hypotenuse: the longest side, across from the right angle.',
            'O': 'That is the opposite: across from {angle}.',
            'A': 'That is the adjacent: next to {angle}, and not the hypotenuse.',
            'a': 'That side touches the right angle. The hypotenuse is across from it.',
            'b': 'That side touches the right angle. The hypotenuse is across from it.'}
SIDE_REVEAL = {'H': 'The hypotenuse: the longest side, across from the right angle.',
               'c': 'The hypotenuse c: the longest side, across from the right angle.',
               'O': 'The opposite: across from {angle}.', 'A': 'The adjacent: next to {angle}.'}
SIDE_ORDER = 'HcOA'


def side_asks(names, roles, angle=''):
    """The name step's asks: tap each side in roles, hypotenuse first.
    names {side id: role}; angle the angle's words (30\u00b0) for O and A."""
    by_role = {role: side_id for side_id, role in names.items()}
    asks = []
    for role in sorted(roles, key=SIDE_ORDER.index):
        asks.append({'side': by_role[role], 'sides': sorted(names),
                     'prompt': SIDE_PROMPTS[role].format(angle=angle),
                     'reveal': SIDE_REVEAL[role].format(angle=angle),
                     'why': {side_id: SIDE_WHY[other].format(angle=angle)
                             for side_id, other in names.items() if other != role}})
    return asks


def maths(tex):
    return '<span data-tex="%s"></span>' % html.escape(tex, quote=True)


# Solving equations: the first move, by kind (solving.py). (prompt, options
# [(id, text, why)], right id, reveal). Ids are the moves.
EQUATION_ASKS = {
    'linear': ('To get x on its own, what comes off first?',
               [('added', 'The number added on (or taken away)', None),
                ('front', 'The number in front of x',
                 'That works too, but then every term must be divided: take the added number off first.'),
                ('none', 'Nothing: x is already alone', 'x has a number in front of it and one added on.')],
               'added', 'The number added on: undo it on both sides, then divide.'),
    'both_sides': ('There are x terms on both sides. What first?',
                   [('gather', 'Get the x terms on one side', None),
                    ('divide', 'Divide by the number in front of x',
                     'With x on both sides there is no single number in front of x yet.'),
                    ('numbers', 'Add the numbers', 'The numbers are on different sides: move one across first.')],
                   'gather', 'Gather the x terms on one side, the numbers on the other.'),
    'brackets': ('What does the number in front of a bracket do?',
                 [('every', 'Multiplies every term inside', None),
                  ('first', 'Multiplies the first term only', 'It multiplies everything inside, the number too.'),
                  ('adds', 'Adds to every term', 'Written next to a bracket means times, not plus.')],
                 'every', 'It multiplies every term inside: expand it.'),
    'fraction': ('How do we clear a fraction?',
                 [('times', 'Multiply every term by its bottom', None),
                  ('divide', 'Divide every term by its bottom',
                   'Dividing makes more fractions: multiplying by the bottom cancels it.'),
                  ('take', 'Take its bottom away', 'Taking away does not undo dividing: multiplying does.')],
                 'times', 'Multiply every term by its bottom, one bottom at a time, then cancel.'),
    'under': ('x is in the bottom of a fraction. How do we free it?',
              [('times', 'Multiply every term by the bracket', None),
               ('divide', 'Divide by the bracket', 'Dividing puts the bracket under more: multiplying cancels it.'),
               ('expand', 'Expand the bracket', 'Nothing multiplies that bracket: it divides, so there is nothing to expand.')],
              'times', 'Multiply every term by the bracket: it cancels from the bottom.'),
}
EQUATION_ASK_OF = {'linear': 'linear', 'both_sides': 'both_sides', 'brackets': 'brackets',
                   'one_fraction': 'fraction', 'fraction_eq': 'fraction', 'two_fraction': 'fraction',
                   'under': 'under', 'under_plus': 'under'}


# Changing the subject: the first move, by kind (subject.py). {s} is the subject.
SUBJECT_ASKS = {
    'steps': ('To get {s} on its own, what do we undo first?',
              [('last', 'What was done to {s} last (the + or −)', None),
               ('first', 'What was done to {s} first (the ×)',
                'Undo in reverse: what happened to {s} last comes off first.'),
               ('swap', 'Swap the sides', 'Swapping changes nothing: {s} still has company.')],
              'last', 'Undo in reverse order: the last thing done to {s} comes off first.'),
    'fractions': ('There is a fraction or a bracket. What first?',
                  [('clear', 'Multiply by the bottom, or deal with the bracket', None),
                   ('leave', 'Leave it and move the rest',
                    'The fraction or bracket wraps {s}: clear it to reach {s}.'),
                   ('root', 'Square root both sides', 'Nothing is squared here.')],
                  'clear', 'Clear the fraction (multiply by its bottom) or the bracket first.'),
    'twice': ('{s} appears twice. How do we get one {s}?',
              [('factor', 'Gather the {s} terms, then take {s} out as a factor', None),
               ('divide', 'Divide by {s}', 'Dividing by {s} cannot free it: {s} would still be in two places.'),
               ('collect', 'Collect them like 3x + 2x',
                'They are not like terms: they have other letters with them. Factorise instead.')],
              'factor', 'Gather the {s} terms on one side, then factorise: {s}(...).'),
    'bottom': ('{s} is in the bottom of a fraction. What first?',
               [('times', 'Multiply both sides by the bottom', None),
                ('divide', 'Divide both sides by the bottom', 'That puts the bottom under again: multiply to cancel it.'),
                ('flip', 'Flip both sides over', 'That works only when each side is one fraction; multiplying always works.')],
               'times', 'Multiply both sides by the bottom: it cancels, and {s} comes up.'),
    'root': ('{s} is squared. How do we undo a square?',
             [('root', 'Square root both sides (once {s}² is alone)', None),
              ('half', 'Halve both sides', 'Squaring is not doubling: undo it with a square root.'),
              ('square', 'Square both sides', 'That makes it {s} to the power 4: undo a square with a root.')],
             'root', 'Get {s}² on its own, then square root both sides.'),
    'inside': ('{s} is inside a square root. How do we free it?',
               [('square', 'Get the root alone, then square both sides', None),
                ('root', 'Square root both sides', 'That puts another root on: undo a root by squaring.'),
                ('expand', 'Expand the root', 'A root does not expand: square it away.')],
               'square', 'Get the square root on its own, then square both sides.'),
}


def subject(question):
    s = coloured(question['target'], question.get('colours') or {})
    prompt, options, right, reveal = SUBJECT_ASKS[question['kind']]
    return [('drop', ask(prompt.format(s=s), [(o, text.format(s=s), why.format(s=s) if why else None)
                                              for o, text, why in options], right, reveal.format(s=s)))]


def equations(question):
    prompt, options, right, reveal = EQUATION_ASKS[EQUATION_ASK_OF[question['kind']]]
    return [('drop', ask(prompt, options, right, reveal))]


BY_TOPIC = {'subject': subject, 'equation': equations, 'shapes': shapes, 'perimeter': perimeter, 'angles': angles, 'facts': facts, 'parallel': parallel,
            'polygons': polygons, 'pythagoras': pythagoras, 'trig': trig, 'cosine': cosine,
            'area': area, 'sequence': sequences, 'formula': formulas}


# ---- Building asks ----------------------------------------------------------

def ask(prompt, options, answer, reveal, wrong=None, show=None):
    """An ask step: options [(id, text, why)], the right id, the reveal.
    A wrong option with no why of its own takes wrong. show names a part of
    the statement (formula) kept hidden until the ask is answered."""
    step = {'prompt': prompt, 'answer': answer, 'reveal': reveal,
            'options': [{'id': option_id, 'text': html.escape(text) if '<' not in text else text,
                         'why': why or (wrong if option_id != answer else None)}
                        for option_id, text, why in options]}
    if show:
        step['show'] = show
    return step


def total_ask(prompt, total, whys, choices=(90, 180, 360)):
    options = [(str(value), '%d°' % value, whys.get(value)) for value in choices]
    return ask(prompt, options, str(total), '%d°.' % total)


def signed(value):
    return '+%d' % value if value > 0 else '−%d' % -value


def coloured(letter, colours):
    tex = '\\textcolor{%s}{%s}' % (colours[letter], letter) if letter in colours else letter
    return '<span data-tex="%s"></span>' % html.escape(tex, quote=True)
