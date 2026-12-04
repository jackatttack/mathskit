"""Solving quadratics by factorising (phase 1: x² + bx + c, a = 1).

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind) -> a question dict (contracts.py shape)

Kinds, easiest first (the set's levels in sets.py):
    positive    x² + bx + c = 0, every number positive: (x + 2)(x + 3)
    negative    x² + bx + c = 0 with minus signs: (x - 4)(x + 2)
    take_out    x² + bx = 0: take x out, x(x + 5) = 0
    squares     x² - 9 = 0: the difference of two squares
    rearrange   x² + 2x = 15, x(x + 3) = 40: everything on one side first

On the board (algebrakit, 2026-12-04): once one side is 0, Factorise
offers every factor pair of the end number as chips; one dragged onto the
empty brackets is expanded to check it; the pair that works becomes the
line. Each bracket = 0 then splits the board into two small boards,
solved apart: x = -2 or x = -3.

A question:
    id          'quadratic.positive'
    topic       'quadratic'
    kind        one of KINDS
    target      'x'
    statement   HTML: 'Solve' and the equation (data-tm-equation, it drops)
    answer      None (two answers: the board says when both are found)
    exact       '-3 or -2', the roots smallest first (the off-device player checks it)
    script      question, drop (the equation becomes the board)
    board       {kind: 'algebra', equation, letters: 'x'}
"""
import html

from . import solving

# ---- Settings (editable) --------------------------------------------------
ROOTS = [n for n in range(-9, 10) if n]          # the two answers come from these (never the same twice)
SQUARES = range(2, 11)                            # x² - k² = 0
TRIES = 400                                       # draws before a kind gives up (a generator bug)

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('positive', 'negative', 'take_out', 'squares', 'rearrange')
CAPTIONS = {
    'positive': 'Factorise: try factor pairs of the end number',
    'negative': 'Factorise: the pair must multiply to the end number and add to the middle',
    'take_out': 'Take x out, then each bracket = 0',
    'squares': 'Factorise: the middle has to come to 0',
    'rearrange': 'Get everything on one side, = 0, first',
}


def question(rng, kind):
    if kind not in MAKERS:
        raise ValueError('No quadratic kind %r; try one of %s' % (kind, ', '.join(KINDS)))
    for _ in range(TRIES):
        made = MAKERS[kind](rng)
        if made is None:
            continue
        text, roots = made
        if all(solving.solves(text, root) for root in roots):
            return built(kind, text, roots)
    raise solving.NoQuestion('%s: no quadratic in %d tries' % (kind, TRIES))


def built(kind, text, roots):
    return {
        'id': 'quadratic.%s' % kind,
        'topic': 'quadratic',
        'kind': kind,
        'target': 'x',
        'colours': {},
        'statement': ('Solve <span data-tex="%s" data-tm-equation></span>'
                      % html.escape('\\displaystyle ' + solving.tex_of(text), quote=True)),
        'answer': None,
        'exact': ' or '.join(str(root) for root in sorted(set(roots))),
        'script': [{'kind': 'question'},
                   {'kind': 'drop', 'from': 'equation', 'caption': CAPTIONS[kind]}],
        'board': {'kind': 'algebra', 'equation': text, 'letters': 'x'},
    }


# ---- Making each kind: pick the roots first, build round them ----------------

def expanded(r, s):
    """(x - r)(x - s) -> (b, c) of x² + bx + c."""
    return -(r + s), r * s


def quadratic(b, c):
    """'x^2 + 5x + 6' (b or c of 0 left out)."""
    rest = solving.join([(b, 'x'), (c, '')])
    if rest == '0':
        return 'x^2'
    return 'x^2 ' + ('- ' + rest[1:] if rest.startswith('-') else '+ ' + rest)


def positive(rng):
    r, s = -rng.randint(1, 9), -rng.randint(1, 9)
    b, c = expanded(r, s)
    if r == s or c > 30:
        return None
    return '%s = 0' % quadratic(b, c), (r, s)


def negative(rng):
    r, s = rng.choice(ROOTS), rng.choice(ROOTS)
    b, c = expanded(r, s)
    if r == s or b == 0 or (b > 0 and c > 0) or abs(c) > 40:
        return None
    return '%s = 0' % quadratic(b, c), (r, s)


def take_out(rng):
    r = rng.choice(ROOTS)
    b, _ = expanded(0, r)
    return '%s = 0' % quadratic(b, 0), (0, r)


def squares(rng):
    k = rng.choice(SQUARES)
    return '%s = 0' % quadratic(0, -k * k), (-k, k)


def rearrange(rng):
    r, s = rng.choice(ROOTS), rng.choice(ROOTS)
    b, c = expanded(r, s)
    if c >= 0 or r == s or abs(c) > 60:         # = a positive number
        return None
    if rng.random() < 0.5:
        # x² + bx = -c (x² + 2x = 15)
        return '%s = %d' % (quadratic(b, 0), -c), (r, s)
    # x(x + b) = -c (x(x + 3) = 40)
    if b == 0:
        return None
    return 'x(%s) = %d' % (solving.join([(1, 'x'), (b, '')]), -c), (r, s)


MAKERS = {'positive': positive, 'negative': negative, 'take_out': take_out, 'squares': squares,
          'rearrange': rearrange}
