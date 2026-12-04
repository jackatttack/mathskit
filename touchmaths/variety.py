"""Variety for any question in x: plain numbers, minus signs, brackets, any letter.

Role: clean · Part of: touchmaths/questions · Pure

    dressed(make, numbers=..., negatives=..., brackets=..., letter=...)
        -> a maker: make's questions in that style (sets.py levels)
    dress(question, rng, ...) -> the question in that style, or None
    harder(make, rng)  -> brackets, minus signs and any letter (the Harder levels)

One variability system for every set whose question is lengths or angles
in x (docs/DESIGN_2026-12-03.txt, part 4). 2026-12-04: easier
versions are number focused; harder ones carry more awkward algebra:
mostly numbers, negatives and brackets (fractions and decimals wait for
numberkit). Generators stay as they are; a style re-writes what they make:

    numbers    every labelled length is a number but one, which is x or
               2x... (x becomes what that one is worth, over its number).
    negatives  lengths in x written again with a minus: 70 as 90 - x or
               3x - 20 when x is 20. At least one per question.
    brackets   a length whose number and x share a factor is written with
               it outside: 2x + 10 as 2(x + 5). At least one per question,
               so the student expands.
    letter     x becomes a letter from LETTERS (n, p, t...), everywhere:
               labels, captions, the statement and the board, which colours
               it as x (algebrakit's lead).

Every length keeps its value, so the figure, the totals and the statement
stay true; worked-out sides (perimeter's implied sides) are worked out
again from their sources, and the equation is rebuilt term by term from
the labels in it. A question whose board is not a sum of its labels (a
subject board, a polygon's angle sum) is left as it is: dress returns
None and dressed draws another. The smokes and tests/play_boards.js check
every style like any other question.
"""
import copy
import math
import re

from . import lengths, perimeter

# ---- Settings (editable) --------------------------------------------------
LETTERS = ('n', 'p', 't', 'k', 'm', 'w', 'a', 'x')   # any letter but the ones a question already uses
BRACKET_SHARE = 0.6           # share of lengths that can take a bracket that do
NEGATIVE_SHARE = 0.6          # share of lengths in x written again with a minus
NUMBER_MULTIPLES = (1, 1, 1, 2, 3, 4, 5)   # numbers: the one length in x is this times x
NEGATIVE_COEFFICIENTS = (-1, -2, -3, 2, 3, 4, 1)
LARGEST_CONSTANT = 200        # a rewritten length's number stays this size or less
TRIES = 60                    # questions drawn before a style gives up

# ---- Rules (do not tune) ---------------------------------------------------
TEX_ATTRIBUTE = re.compile(r'data-tex="([^"]*)"')
LONE_X = re.compile(r'(?<![\\A-Za-z])x(?![A-Za-z])')
CONSTANT_SIDE = re.compile(r'^(-?\d+|[A-Za-z])$')


def dressed(make, numbers=False, negatives=False, brackets=False, letter=False):
    """A maker whose questions come in this style (sets.py levels)."""
    def maker(rng):
        for _ in range(TRIES):
            question = dress(make(rng), rng, numbers=numbers, negatives=negatives,
                             brackets=brackets, letter=letter)
            if question is not None:
                return question
        raise ValueError('no question took this style in %d tries' % TRIES)
    return maker


def harder(make, rng):
    """make(rng)'s question with brackets to expand, minus signs and its own letter."""
    return dressed(make, negatives=True, brackets=True, letter=True)(rng)


def dress(question, rng, numbers=False, negatives=False, brackets=False, letter=False):
    """The question in a style, or None when it cannot take it."""
    if numbers or negatives or brackets:
        question = reshaped(question, rng, numbers, negatives, brackets)
        if question is None:
            return None
    if letter:
        question = renamed(question, pick_letter(question, rng))
    return question


# ---- Reshaping lengths --------------------------------------------------------

def reshaped(question, rng, numbers, negatives, brackets):
    labelled = items(question)
    board = question.get('board') or {}
    x = question.get('answer')
    if not labelled or board.get('subject') or not isinstance(x, int) or 'x' not in board.get('letters', ''):
        return None
    out = copy.deepcopy(question)
    labelled = items(out)
    old_texts = [item['text'] for item in labelled]
    worth = {id(item): lengths.value(item['length'], {'x': x}) for item in labelled}
    base = [item for item in labelled if not item.get('from')]
    groups = {}
    for item in base:
        groups.setdefault(item['text'], []).append(item)

    new_x = x
    chosen = {}
    if numbers:
        candidates = [text for text, members in groups.items() if worth[id(members[0])] > 1]
        if not candidates:
            return None
        unknown = rng.choice(sorted(candidates))
        value = worth[id(groups[unknown][0])]
        multiples = [k for k in NUMBER_MULTIPLES if value % k == 0 and value // k > 1]
        if len(labelled) == 2:          # x = 75 would be no question: 2x = 150
            multiples = [k for k in multiples if k > 1]
        if not multiples:
            return None
        k = rng.choice(multiples)
        new_x = value // k
        for text, members in groups.items():
            chosen[text] = lengths.make(k) if text == unknown else lengths.make(0, worth[id(members[0])])
    else:
        for text, members in groups.items():
            chosen[text] = dict(members[0]['length'])
        if negatives:
            in_x = sorted(text for text in groups if lengths.has_letter(groups[text][0]['length']))
            picked = [text for text in in_x if rng.random() < NEGATIVE_SHARE] or in_x[:1]
            for text in picked:
                made = with_minus(worth[id(groups[text][0])], x, rng)
                if made is None:
                    return None
                chosen[text] = made
    for text, members in groups.items():
        for item in members:
            item['length'] = dict(chosen[text])

    if not rework(out, labelled, worth, new_x):
        return None
    if negatives and not any(has_minus(item['length']) for item in labelled):
        return None
    for item in labelled:
        item['text'], item['pieces'] = lengths.text(item['length']), lengths.pieces(item['length'])

    rewrites = {}
    if brackets:
        forms = {}
        for item in labelled:
            form = bracket_form(item['length'])
            if form and item['text'] not in forms:
                forms[item['text']] = form
        picked = [text for text in sorted(forms) if rng.random() < BRACKET_SHARE] or sorted(forms)[:1]
        if not picked:
            return None
        rewrites = {text: forms[text] for text in picked}
        for item in labelled:
            if item['text'] in rewrites:
                factor, inside = rewrites[item['text']]
                item['text'], item['pieces'] = bracket_text(factor, inside), bracket_pieces(factor, inside)
    renote(out, labelled, rewrites)

    new_texts = [item['text'] for item in labelled]
    for holder in (out, out['board']):
        if holder.get('equation'):
            rebuilt = rebuild(holder['equation'], old_texts, labelled)
            if rebuilt is None:
                return None
            holder['equation'] = rebuilt
    if not solvable(out['board']['equation'], labelled, old_texts):
        return None
    if out.get('topic') == 'perimeter':
        perimeter.rescript(out)         # its working-out boards come from the sides
    else:
        swaps = dict(zip(old_texts, new_texts))
        out['script'] = [dict((key, swap_texts(value, swaps) if isinstance(value, str) else value)
                              for key, value in step.items()) for step in out['script']]
    out['answer'] = new_x
    if 'x_drawn' in out:
        out['x_drawn'] = new_x
    return out


def with_minus(value, x, rng):
    """value as a x + b, worth value when x is x, with a minus in it."""
    options = list(NEGATIVE_COEFFICIENTS)
    rng.shuffle(options)
    for a in options:
        b = value - a * x
        if b and (a < 0 or b < 0) and abs(b) <= LARGEST_CONSTANT:
            return lengths.make(a, b)
    return None


def has_minus(length):
    return any(amount < 0 for amount in length.values())


def rework(question, labelled, worth, x):
    """Worked-out items again from their sources; False if a value moved."""
    by_id = {item.get('id'): item for item in labelled}
    waiting = [item for item in labelled if item.get('from')]
    for _ in range(len(waiting) + 1):
        for item in list(waiting):
            sources = [by_id.get(name) for name in item['from'].get('sides', [])]
            if any(source is None or source in waiting for source in sources):
                continue
            how = item['from']['how']
            if how == 'equal':
                item['length'] = dict(sources[0]['length'])
            elif how == 'sum':
                item['length'] = lengths.add(sources[0]['length'], sources[1]['length'])
            elif how == 'difference':
                item['length'] = lengths.subtract(sources[0]['length'], sources[1]['length'])
            else:
                return False
            waiting.remove(item)
    if waiting:
        return False
    return all(lengths.value(item['length'], {'x': x}) == worth[id(item)] for item in labelled)


def renote(question, labelled, rewrites):
    """Each worked-out item's note written again from its new sources."""
    by_id = {item.get('id'): item for item in labelled}
    for item in labelled:
        if item.get('from'):
            sources = [by_id[name] for name in item['from']['sides']]
            perimeter.implied(item, item['from']['how'], sources)
            if rewrites:
                item['from']['note'] = in_tex_attributes(item['from']['note'], rewrites)


def terms(side, texts):
    """side ('8 + 9 - x + 8') split into the next labels in texts, in order:
    (how many it took, the constant left or None); None if it does not split."""
    taken, at = 0, 0
    while taken < len(texts):
        text = texts[taken]
        follows = side[at + len(text):at + len(text) + 3]
        if side.startswith(text, at) and (at + len(text) == len(side) or follows == ' + '):
            taken += 1
            at += len(text) + (3 if follows == ' + ' else 0)
            if at >= len(side):
                return taken, None
        else:
            break
    rest = side[at:]
    if taken == 0 and CONSTANT_SIDE.match(rest):
        return 0, rest
    return None


def split(equation, texts):
    """[(labels taken, constant)] for each side of equation, or None."""
    sides = equation.split(' = ')
    if len(sides) != 2:
        return None
    found, start = [], 0
    for side in sides:
        made = terms(side, texts[start:])
        if made is None:
            return None
        found.append((list(range(start, start + made[0])), made[1]))
        start += made[0]
    return found if start == len(texts) else None


def rebuild(equation, old_texts, labelled):
    parts = split(equation, old_texts)
    if parts is None:
        return None
    return ' = '.join(' + '.join(labelled[index]['text'] for index in taken) if taken else constant
                      for taken, constant in parts)


def solvable(equation, labelled, old_texts):
    """True when x is still on the board once both sides are collected."""
    parts = split(equation, [item['text'] for item in labelled])
    if parts is None:
        return False
    left = sum(labelled[index]['length'].get('x', 0) for index in parts[0][0])
    right = sum(labelled[index]['length'].get('x', 0) for index in parts[1][0])
    return left != right


def swap_texts(html_text, swaps):
    """Labels written again inside captions' maths, where a label sits whole."""
    def one(found):
        tex = found.group(1)
        for old, new in swaps.items():
            if old != new:
                tex = re.sub(r'(?<=[{(])' + re.escape(old) + r'(?=[})])', new, tex)
        return 'data-tex="%s"' % tex
    return TEX_ATTRIBUTE.sub(one, html_text)


# ---- Brackets ---------------------------------------------------------------

def bracket_form(length):
    """(factor, inside) when the length's x and number share a factor of
    2 or more, else None: {x: 2, '': 10} -> (2, {x: 1, '': 5})."""
    letters = [key for key in length if key]
    if len(letters) != 1 or '' not in length:
        return None
    factor = math.gcd(abs(length[letters[0]]), abs(length['']))
    if factor < 2:
        return None
    return factor, {key: amount // factor for key, amount in length.items()}


def bracket_text(factor, inside):
    return '%d(%s)' % (factor, lengths.text(inside))


def bracket_pieces(factor, inside):
    return ([{'tex': str(factor), 'family': ''}, {'tex': '(', 'family': 'op'}] +
            lengths.pieces(inside) + [{'tex': ')', 'family': 'op'}])


def items(question):
    """Every labelled length or angle in the question (sides, angles)."""
    return [item for key in ('sides', 'angles') for item in question.get(key) or []
            if item.get('length') and item.get('pieces')]


def in_tex_attributes(html_text, rewrites):
    """Rewrites inside captions' maths, where a length sits whole in {} or ()."""
    def one(found):
        tex = found.group(1)
        for text, (factor, inside) in rewrites.items():
            pattern = r'(?<=[{(])' + re.escape(text) + r'(?=[})])'
            tex = re.sub(pattern, bracket_text(factor, inside), tex)
        return 'data-tex="%s"' % tex
    return TEX_ATTRIBUTE.sub(one, html_text)


# ---- Letters ----------------------------------------------------------------

def pick_letter(question, rng):
    used = set(question['board'].get('letters', '')) - {'x'}
    return rng.choice([letter for letter in LETTERS if letter not in used])


def renamed(question, letter):
    """The question with x written as letter everywhere it is maths."""
    if letter == 'x':
        return question
    return rename_value(question, letter, key=None)


def rename_value(value, letter, key):
    if isinstance(value, dict):
        out = {}
        for name, inner in value.items():
            new_name = letter if (key in ('length',) and name == 'x') else name
            out[new_name] = rename_value(inner, letter, name)
        if key == 'board':
            out['lead'] = letter
        return out
    if isinstance(value, list):
        return [rename_value(inner, letter, key) for inner in value]
    if not isinstance(value, str):
        return value
    if key in ('equation', 'text', 'tex', 'letters', 'subject'):
        return LONE_X.sub(letter, value) if key != 'letters' else value.replace('x', letter)
    if key == 'family':
        return value      # x1 stays: the figure colours the question's own letter as x (stage.css)
    return TEX_ATTRIBUTE.sub(lambda found: 'data-tex="%s"' % LONE_X.sub(letter, found.group(1)), value)
