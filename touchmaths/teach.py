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
    (Solving equations and Changing the subject ask nothing: 2026-12-04,
    tapping what to do next was annoying there; asks that choose something,
    like the formula, stay.)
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


def quad_area(question):
    """Ask which equation gives the area before revealing and dropping it."""
    area_val = question['area']
    a, b = question['side_a'], question['side_b']
    s_a = 'x' if a == 0 else ('x + %d' % a if a > 0 else 'x - %d' % -a)
    s_b = 'x' if b == 0 else ('x + %d' % b if b > 0 else 'x - %d' % -b)
    eq_tex = question['equation_tex']
    if question['shape'] == 'triangle':
        prod = '%s(%s) = %d' % (s_a, s_b, area_val)
        doubled = '2%s(%s) = %d' % (s_a, s_b, area_val)
        options = [
            ('area', maths(eq_tex), None),
            ('no_half', maths(prod), 'A triangle is half of a rectangle — divide base × height by 2.'),
            ('double', maths(doubled), 'Halve base × height for a triangle, do not double it.'),
        ]
        reveal = 'Area of a triangle = ½ × base × height: %s.' % maths(eq_tex)
    else:
        sum_tex = '%s + %s = %d' % (s_a, s_b, area_val)
        perim_tex = '2(%s) + 2(%s) = %d' % (s_a, s_b, area_val)
        options = [
            ('area', maths(eq_tex), None),
            ('sum', maths(sum_tex), 'Adding two sides does not give the area — multiply length × width.'),
            ('perim', maths(perim_tex), 'That is the perimeter (distance around), not the area.'),
        ]
        reveal = 'Area of a rectangle = length × width: %s.' % maths(eq_tex)
    return [('drop', ask('Which equation gives the area?', options, 'area', reveal, show='equation'))]


BY_TOPIC = {'shapes': shapes, 'quad_area': quad_area, 'perimeter': perimeter, 'angles': angles, 'facts': facts,
            'parallel': parallel, 'polygons': polygons, 'pythagoras': pythagoras, 'trig': trig, 'cosine': cosine,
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
