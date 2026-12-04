"""Perimeter questions: shapes whose sides are lengths in x.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, shape=None, setup=None) -> a question dict (below)

Shapes:
    rectangle   two sides given; the opposite sides are equal
    l_shape     four sides given; the other two come from the sides
                opposite them, as a sum or a difference
Set ups:
    find_x      the perimeter is a number: find x
    in_terms    the perimeter is y: find x in terms of y

A question:
    id              'perimeter.l_shape.find_x'
    topic           'perimeter'
    shape, setup    as above
    points          corners [x, y] in drawing units, y down, clockwise
                    from the top left, fitted inside DRAW_BOX
    sides           in order round the shape, each:
                      id       's1', 's2'...
                      a, b     indexes of its two corners in points
                      length   a length (lengths.py)
                      text     the length as text
                      pieces   its label piece by piece (lengths.pieces)
                      given    True when the question states it
                      from     None, or for an implied side:
                               {how: 'equal'|'sum'|'difference',
                                sides: [ids], note: HTML caption,
                                tones: {side id: 1|2|3} for the
                                stage's colours (see implied)}
    statement       HTML; maths sits in <span data-tex="...">, and the
                    total carries data-tm-total so it can fly to the board
    total           the perimeter: a number, or 'y'
    total_family    '' for a number, 'y1' for y
    equation        'side + side + ... = total', for algebrakit's reader
    perimeter_note  caption while the sides gather
    board_note      caption once the board is up
    x_drawn         the x the drawing is to scale for
    script          figure, imply per worked-out side, gather, board
                    (contracts.py)
    board           {kind: 'algebra', equation, letters, subject}
    answer          x for find_x; None for in_terms (the board judges it)

Every side is positive at x_drawn, and an implied side always equals
what its sources make (tests/smoke_perimeter.py checks both). Some sides
take x away (12 - 2x), so the perimeter's x can come out negative
(40 - 2x = 28) but never cancels: there is always an x to find.
"""
import html
import re

from . import lengths

# ---- Settings (editable) --------------------------------------------------
DRAW_BOX = (300, 200)            # drawing units the figure fits inside
UNIT = 'cm'
X_VALUES = range(2, 10)          # x is one of these
PART_COEFFICIENTS = (0, 1, 1, 2, 3)  # how many x in one part (repeats weight the draw)
PART_CONSTANTS = range(-6, 9)    # the number added to it: negatives give 2x - 3;
                                 # part() keeps every side sensible
TAKE_AWAY_SHARE = 0.3            # share of parts that take x away from a number: 12 - 2x
TAKE_AWAY_COEFFICIENTS = (-1, -1, -2)
TAKE_AWAY_CONSTANTS = range(8, 25)
SMALLEST_PART = 2                # no part shorter than this once x is known
LARGEST_PART = 14                # ...or longer than this

# ---- Rules (do not tune) ---------------------------------------------------
SHAPES = ('rectangle', 'l_shape')
SUB_LETTER = 's'                 # a worked-out side's own board: s = 11 - x - 2
SETUPS = ('find_x', 'in_terms')


def question(rng, shape=None, setup=None):
    shape = shape or rng.choice(SHAPES)
    setup = setup or rng.choice(SETUPS)
    if shape not in BUILDERS:
        raise ValueError('No perimeter shape %r; try one of %s' % (shape, ', '.join(SHAPES)))
    if setup not in SETUPS:
        raise ValueError('No perimeter set up %r; try one of %s' % (setup, ', '.join(SETUPS)))
    while True:
        x = rng.choice(X_VALUES)
        points, sides = BUILDERS[shape](rng, x)
        whole = {}
        for side in sides:
            whole = lengths.add(whole, side['length'])
        if lengths.has_letter(whole):
            break   # with 12 - 2x about, the x can cancel out: nothing to solve, so draw again

    if setup == 'find_x':
        total = lengths.value(whole, {'x': x})
        statement = ('The perimeter of this shape is %s %s. Find %s.'
                     % (maths(total, total=True), UNIT, maths('x')))
        board_note = 'Solve for %s' % maths('x')
        answer = x
    else:
        total = 'y'
        statement = ('The perimeter of this shape is %s %s. Find %s in terms of %s.'
                     % (maths('y', total=True), UNIT, maths('x'), maths('y')))
        board_note = 'Make %s the subject' % maths('x')
        answer = None

    return {
        'id': 'perimeter.%s.%s' % (shape, setup),
        'topic': 'perimeter',
        'shape': shape,
        'setup': setup,
        'points': fit(points),
        'sides': sides,
        'statement': statement,
        'total': total,
        'total_family': '' if setup == 'find_x' else 'y1',
        'equation': '%s = %s' % (' + '.join(side['text'] for side in sides), total),
        'perimeter_note': 'Perimeter: add up all the sides',
        'board_note': board_note,
        'x_drawn': x,
        'script': script(sides, board_note),
        'board': {'kind': 'algebra',
                  'equation': '%s = %s' % (' + '.join(side['text'] for side in sides), total),
                  'letters': 'x' if setup == 'find_x' else 'xy',
                  'subject': None if setup == 'find_x' else 'x'},
        'answer': answer,
    }


def script(sides, board_note):
    """The steps the stage plays (contracts.py): the figure, each
    worked-out side, the sides gathering into one line, then the board."""
    by_id = {side['id']: side for side in sides}
    steps = [{'kind': 'figure'}]
    for side in sides:
        if side['from']:
            steps += working(side, by_id)
    steps.append({'kind': 'gather', 'caption': 'Perimeter: add up all the sides'})
    steps.append({'kind': 'board', 'caption': board_note})
    return steps


def rescript(question):
    """The script again from the sides as they are now (variety.py rewrites them)."""
    question['script'] = script(question['sides'], question['board_note'])
    return question


def working(side, by_id):
    """A worked-out side's steps. Equal (a rectangle's opposite side): the
    bars slide across and its label shows. A sum or a difference (
    2026-12-03: sub-calculations go on the board): the bars slide across,
    then the working is its own board, s = 11 - x - 2, solved for s, and
    the answer flies onto the side's label."""
    how = side['from']['how']
    if how == 'equal':
        return [{'kind': 'imply', 'side': side['id']}]
    first, second = (by_id[name] for name in side['from']['sides'])
    if how == 'sum':
        sum_text = '%s + %s' % (first['text'], second['text'])
    else:
        bracketed = re.match(r'^\d+\(.*\)$', second['text'])     # 2(x - 3), from variety.py
        later = second['text'] if len(second['length']) <= 1 or bracketed else '(%s)' % second['text']
        sum_text = '%s - %s' % (first['text'], later)
    # Nothing to work out (x and 3 make x - 3): the label just shows.
    if '(' not in sum_text and len(first['length']) + len(second['length']) <= len(side['length']):
        return [{'kind': 'imply', 'side': side['id']}]
    letters = ''.join(sorted(set(SUB_LETTER + ''.join(c for c in sum_text if c.isalpha()))))
    return [
        {'kind': 'imply', 'side': side['id'], 'hold': True,
         'caption': 'The missing side is %s' % maths(sum_text)},
        {'kind': 'board', 'caption': 'Work out the missing side %s' % maths(SUB_LETTER),
         'board': {'kind': 'algebra', 'equation': '%s = %s' % (SUB_LETTER, sum_text), 'letters': letters,
                   'subject': SUB_LETTER, 'simplest': True}},
        {'kind': 'solve', 'answer': side['text']},
        {'kind': 'carry', 'side': side['id'], 'key': side['id'], 'tex': side['text'], 'pieces': side['pieces'],
         'caption': 'The missing side is %s' % maths(side['text'])},
    ]


# ---- Shapes ------------------------------------------------------------------

def rectangle(rng, x):
    while True:
        width, height = part(rng, x), part(rng, x)
        if lengths.has_letter(width) or lengths.has_letter(height):
            break
    w, h = lengths.value(width, {'x': x}), lengths.value(height, {'x': x})
    points = [[0, 0], [w, 0], [w, h], [0, h]]
    sides = [side('s1', 0, 1, width), side('s2', 1, 2, height),
             side('s3', 2, 3, width), side('s4', 3, 0, height)]
    implied(sides[1], 'equal', [sides[3]])
    implied(sides[2], 'equal', [sides[0]])
    return points, sides


def l_shape(rng, x):
    """An L with its top right corner cut away:

        s1 top, s2 down into the step, s3 the step across, s4 down to the
        bottom, s5 the bottom (s1 + s3), s6 the left side (s2 + s4)
    """
    while True:
        top, step_down, step_across, lower = (part(rng, x) for _ in range(4))
        with_x = sum(1 for length in (top, step_down, step_across, lower) if lengths.has_letter(length))
        if with_x >= 2:
            break
    t, u, s, r = (lengths.value(length, {'x': x}) for length in (top, step_down, step_across, lower))
    points = [[0, 0], [t, 0], [t, u], [t + s, u], [t + s, u + r], [0, u + r]]
    sides = [side('s1', 0, 1, top), side('s2', 1, 2, step_down),
             side('s3', 2, 3, step_across), side('s4', 3, 4, lower),
             side('s5', 4, 5, lengths.add(top, step_across)),
             side('s6', 5, 0, lengths.add(step_down, lower))]
    by_id = {item['id']: item for item in sides}
    leave_one_out(rng, by_id, total='s5', parts=('s1', 's3'))
    leave_one_out(rng, by_id, total='s6', parts=('s2', 's4'))
    return points, sides


BUILDERS = {'rectangle': rectangle, 'l_shape': l_shape}


def leave_one_out(rng, by_id, total, parts):
    """Of a total side and the two parts opposite it, leave one unstated:
    the total (a sum of the parts) or a part (a difference)."""
    first, second = parts
    choice = rng.choice(('sum', 'first', 'second'))
    if choice == 'sum':
        implied(by_id[total], 'sum', [by_id[first], by_id[second]])
    elif choice == 'first':
        implied(by_id[first], 'difference', [by_id[total], by_id[second]])
    else:
        implied(by_id[second], 'difference', [by_id[total], by_id[first]])


# ---- Pieces ------------------------------------------------------------------

def part(rng, x):
    """One random length that is a sensible size once x is known: 2x + 3,
    2x - 3, or now and then x taken away from a number, 12 - 2x."""
    while True:
        if rng.random() < TAKE_AWAY_SHARE:
            length = lengths.make(rng.choice(TAKE_AWAY_COEFFICIENTS), rng.choice(TAKE_AWAY_CONSTANTS))
        else:
            length = lengths.make(rng.choice(PART_COEFFICIENTS), rng.choice(PART_CONSTANTS))
        if length and SMALLEST_PART <= lengths.value(length, {'x': x}) <= LARGEST_PART:
            return length


def side(side_id, a, b, length):
    return {'id': side_id, 'a': a, 'b': b, 'length': length,
            'text': lengths.text(length), 'pieces': lengths.pieces(length),
            'given': True, 'from': None}


def implied(target, how, sources):
    """Mark target as worked out from sources. tones colour the sides on
    the stage by role: the parts 1 and 2, the whole 3; equal sides share 1.
    So the long side is always tone 3, whether it is found or used."""
    target['given'] = False
    if how == 'equal':
        tones = {sources[0]['id']: 1, target['id']: 1}
    elif how == 'sum':
        tones = {sources[0]['id']: 1, sources[1]['id']: 2, target['id']: 3}
    else:
        tones = {sources[0]['id']: 3, sources[1]['id']: 1, target['id']: 2}
    target['from'] = {'how': how, 'sides': [source['id'] for source in sources],
                      'tones': tones, 'note': note(how, target, sources, tones)}


def note(how, target, sources, tones):
    if how == 'equal':
        return 'Opposite sides of a rectangle are equal'
    sign = ' + ' if how == 'sum' else ' - '
    working = sign.join(toned(lengths.bracketed(source['length']), tones[source['id']])
                        for source in sources)
    return maths('%s = %s' % (working, toned(target['text'], tones[target['id']])))


def toned(source, tone):
    """TeX in a side's tone colour (stage.css .tm-tone-N)."""
    return '\\htmlClass{tm-tone-%d}{%s}' % (tone, source)


def maths(source, total=False):
    """Inline maths for the stage: KaTeX draws every data-tex span."""
    extra = ' data-tm-total' if total else ''
    return '<span data-tex="%s"%s></span>' % (html.escape(str(source), quote=True), extra)


def fit(points):
    width = max(point[0] for point in points) or 1
    height = max(point[1] for point in points) or 1
    scale = min(DRAW_BOX[0] / width, DRAW_BOX[1] / height)
    return [[round(px * scale, 1), round(py * scale, 1)] for px, py in points]
