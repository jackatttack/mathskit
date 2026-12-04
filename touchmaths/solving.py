"""Solving equations: linear, then fractions, then x underneath.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind) -> a question dict (contracts.py shape)

Kinds, easiest first (the set's levels in sets.py):
    linear       ax + b = c, b - ax = c, c = ax + b
    both_sides   ax + b = cx + d
    brackets     a(x + b) = c, a(x + b) + e = c, a(x + b) = c(x + d)
    one_fraction x/a + b = c, (x + b)/a = c, (px + q)/a = c
    fraction_eq  (x + a)/b = (x + c)/d, x/a + x/b = c
    two_fraction x/a + (x + b)/c = d, (x + a)/b - (x + c)/d = e
    under        a/(x + b) = c, a/(b - x) = c
    under_plus   a/(x + b) + p/q = r (2/(4 - x) - 3/7 = 5)

Every answer is a whole number. The student clears fractions one bottom
at a time (2026-12-04): drag a bottom across = and every term is
multiplied by it (algebrakit: multiplying through), then cancel each.

A question:
    id          'equation.two_fraction'
    topic       'equation'
    kind        one of KINDS
    target      'x'
    statement   HTML: 'Solve' and the equation (data-tm-equation, it drops)
    answer      x
    script      question, drop (the equation becomes the board)
    board       {kind: 'algebra', equation, letters: 'x'}
"""
import html
from fractions import Fraction
from math import gcd

# ---- Settings (editable) --------------------------------------------------
ANSWERS = [n for n in range(-9, 13) if n != 0]   # x
BOTTOMS = (2, 3, 4, 5, 6)                         # the numbers fractions sit over
X_COLOUR = '#58a6ff'                              # algebrakit's --ak-letter, so x matches the board
NUMBER_COLOUR = '#f0883e'                         # algebrakit's --ak-number
TRIES = 400                                       # draws before a kind gives up (a generator bug)
LARGEST = 36                                      # no answer bigger than this (x/5 + x/6 = 22 is x = 60)

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('linear', 'both_sides', 'brackets', 'one_fraction', 'fraction_eq', 'two_fraction', 'under',
         'under_plus')


class NoQuestion(ValueError):
    """A kind found no numbers that fit in TRIES draws."""


def question(rng, kind):
    if kind not in MAKERS:
        raise ValueError('No equation kind %r; try one of %s' % (kind, ', '.join(KINDS)))
    for _ in range(TRIES):
        equation = MAKERS[kind](rng)
        if equation is None:
            continue
        text, answer = equation
        if abs(answer) <= LARGEST and solves(text, answer):
            return built(kind, text, answer)
    raise NoQuestion('%s: no equation in %d tries' % (kind, TRIES))


def built(kind, text, answer):
    return {
        'id': 'equation.%s' % kind,
        'topic': 'equation',
        'kind': kind,
        'target': 'x',
        'colours': {},
        'statement': ('Solve <span data-tex="%s" data-tm-equation></span>'
                      % html.escape('\\displaystyle ' + tex_of(text), quote=True)),
        'answer': answer,
        'script': [{'kind': 'question'},
                   {'kind': 'drop', 'from': 'equation', 'caption': CAPTIONS[kind]}],
        'board': {'kind': 'algebra', 'equation': text, 'letters': 'x'},
    }


CLEAR = 'Clear the fractions: drag a bottom across =, then cancel each term'
CAPTIONS = {
    'linear': 'Get x on its own',
    'both_sides': 'Gather the x terms on one side, the numbers on the other',
    'brackets': 'Expand the bracket first',
    'one_fraction': CLEAR,
    'fraction_eq': CLEAR,
    'two_fraction': CLEAR,
    'under': 'Free x from the bottom: drag the bracket across =',
    'under_plus': 'Drag the bracket across = first, then the other bottom',
}


# ---- Making each kind: pick the answer first, build round it ---------------

def linear(rng):
    x, a, b = rng.choice(ANSWERS), rng.randint(2, 9), rng.choice([n for n in range(-15, 16) if n])
    form = rng.choice(('ax+b=c', 'b-ax=c', 'c=ax+b'))
    if form == 'ax+b=c':
        return '%s = %d' % (join([(a, 'x'), (b, '')]), a * x + b), x
    if form == 'b-ax=c':
        return '%s = %d' % (join([(b, ''), (-a, 'x')]), b - a * x), x
    return '%d = %s' % (a * x + b, join([(a, 'x'), (b, '')])), x


def both_sides(rng):
    x, a = rng.choice(ANSWERS), rng.randint(2, 9)
    c = rng.choice([n for n in range(1, 10) if n != a])
    b = rng.choice([n for n in range(-12, 13) if n])
    d = a * x + b - c * x
    return '%s = %s' % (join([(a, 'x'), (b, '')]), join([(c, 'x'), (d, '')])), x


def brackets(rng):
    x, a, b = rng.choice(ANSWERS), rng.randint(2, 6), rng.choice([n for n in range(-6, 7) if n])
    if x + b == 0:
        return None
    inside = '(%s)' % join([(1, 'x'), (b, '')])
    form = rng.choice(('a(x+b)=c', 'a(x+b)+e=c', 'a(x+b)=c(x+d)'))
    if form == 'a(x+b)=c':
        return '%d%s = %d' % (a, inside, a * (x + b)), x
    if form == 'a(x+b)+e=c':
        e = rng.choice([n for n in range(-9, 10) if n])
        return '%d%s %s = %d' % (a, inside, signed(e), a * (x + b) + e), x
    value = a * (x + b)
    c = rng.choice([n for n in range(2, 7) if n != a])
    if value % c or value // c - x == 0:
        return None
    return '%d%s = %d(%s)' % (a, inside, c, join([(1, 'x'), (value // c - x, '')])), x


def one_fraction(rng):
    a = rng.choice(BOTTOMS)
    form = rng.choice(('x/a+b=c', '(x+b)/a=c', '(px+q)/a=c'))
    if form == 'x/a+b=c':
        k = rng.choice([n for n in range(-6, 9) if n])
        b = rng.choice([n for n in range(-9, 10) if n])
        return 'x/%d %s = %d' % (a, signed(b), k + b), a * k
    x = rng.choice(ANSWERS)
    if form == '(x+b)/a=c':
        c = rng.choice([n for n in range(-6, 9) if n])
        b = a * c - x
        if not b:
            return None
        return '(%s)/%d = %d' % (join([(1, 'x'), (b, '')]), a, c), x
    p = rng.randint(2, 5)
    q = rng.choice([n for n in range(-9, 10) if n])
    if (p * x + q) % a or gcd(p, a) == a:
        return None
    return '(%s)/%d = %d' % (join([(p, 'x'), (q, '')]), a, (p * x + q) // a), x


def fraction_eq(rng):
    b, d = rng.sample(BOTTOMS, 2)
    if rng.random() < 0.5:
        # x/a + x/b = c: x a multiple of both bottoms
        lcm = b * d // gcd(b, d)
        x = lcm * rng.choice([-2, -1, 1, 2])
        return 'x/%d + x/%d = %d' % (b, d, x // b + x // d), x
    x, v = rng.choice(ANSWERS), rng.choice([n for n in range(-5, 7) if n])
    a, c = b * v - x, d * v - x
    if not a or not c:
        return None
    return '(%s)/%d = (%s)/%d' % (join([(1, 'x'), (a, '')]), b, join([(1, 'x'), (c, '')]), d), x


def two_fraction(rng):
    a, c = rng.sample(BOTTOMS, 2)
    x = a * rng.choice([n for n in range(-4, 5) if n])
    b = rng.choice([n for n in range(-9, 10) if n])
    if (x + b) % c or x + b == 0:
        return None
    if rng.random() < 0.6:
        # x/a + (x + b)/c = d (x/3 + (x - 3)/2 = 5)
        return 'x/%d + (%s)/%d = %d' % (a, join([(1, 'x'), (b, '')]), c, x // a + (x + b) // c), x
    # (x + e)/a - (x + b)/c = f
    e = rng.choice([n for n in range(-9, 10) if n])
    if (x + e) % a or x + e == 0:
        return None
    return '(%s)/%d - (%s)/%d = %d' % (join([(1, 'x'), (e, '')]), a, join([(1, 'x'), (b, '')]), c,
                                       (x + e) // a - (x + b) // c), x


def under(rng):
    x, c = rng.choice(ANSWERS), rng.choice([n for n in range(-6, 7) if n not in (0, 1)])
    b = rng.choice([n for n in range(-9, 10) if n])
    if rng.random() < 0.5:
        bottom = x + b
        inside = join([(1, 'x'), (b, '')])
    else:
        bottom = b - x
        inside = join([(b, ''), (-1, 'x')])
    if bottom == 0 or abs(c * bottom) > 60:
        return None
    a = c * bottom
    if a < 0:
        return None
    return '%d/(%s) = %d' % (a, inside, c), x


def under_plus(rng):
    # a/(bracket) + p/q = r: a/(bracket) = (rq - p)/q, so bracket = aq/(rq - p).
    q = rng.choice(BOTTOMS + (7,))
    p = rng.choice([n for n in range(-6, 7) if n and n % q])
    r = rng.choice([n for n in range(1, 7)])
    left = r * q - p
    a = rng.randint(1, 9)
    if not left or (a * q) % left:
        return None
    bottom = a * q // left
    x = rng.choice(ANSWERS)
    if rng.random() < 0.5:
        b = bottom - x
        inside = join([(1, 'x'), (b, '')])
    else:
        b = bottom + x
        inside = join([(b, ''), (-1, 'x')])
    if not b or not bottom:
        return None
    return '%d/(%s) %s %d/%d = %d' % (a, inside, '-' if p < 0 else '+', abs(p), q, r), x


MAKERS = {'linear': linear, 'both_sides': both_sides, 'brackets': brackets, 'one_fraction': one_fraction,
          'fraction_eq': fraction_eq, 'two_fraction': two_fraction, 'under': under, 'under_plus': under_plus}


# ---- Checking and writing ---------------------------------------------------

def solves(text, answer):
    """Does x = answer make both sides equal (and no bottom zero)?"""
    from . import checks
    try:
        _, left, right = checks.substituted(text, {'x': Fraction(answer)})
    except ZeroDivisionError:
        return False
    return left == right


def join(parts):
    """[(3, 'x'), (-4, '')] -> '3x - 4' (a coefficient of 1 is left off)."""
    out = []
    for index, (n, letter) in enumerate(parts):
        if not n:
            continue
        size = '' if abs(n) == 1 and letter else str(abs(n))
        body = size + letter
        if not out:
            out.append(('-' if n < 0 else '') + body)
        else:
            out.append(('- ' if n < 0 else '+ ') + body)
    return ' '.join(out) or '0'


def signed(n):
    return '+ %d' % n if n > 0 else '- %d' % -n


def tex_of(text):
    """The equation as TeX: fractions stacked, x in its colour, numbers in theirs."""
    from . import checks
    left, right = text.split('=')
    return '%s = %s' % (side_tex(checks.parse(left)), side_tex(checks.parse(right)))


def side_tex(node):
    kind = node[0]
    if kind == 'num':
        return '\\textcolor{%s}{%s}' % (NUMBER_COLOUR, node[1])
    if kind == 'var':
        return '\\textcolor{%s}{%s}' % (X_COLOUR, node[1])
    if kind == 'neg':
        return '-' + side_tex(node[1])
    if kind == '()':
        return '(%s)' % side_tex(node[1])
    left, right = side_tex(node[1]), side_tex(node[2])
    if kind == '/':
        return '\\frac{%s}{%s}' % (bare(node[1], left), bare(node[2], right))
    if kind == '^':
        return '%s^{%s}' % (left, right)        # x^2: the 2 raised
    if kind == '*':
        return left + right                     # 3x, 2(x + 1): written side by side
    return '%s %s %s' % (left, kind, right)


def bare(node, written):
    return written[1:-1] if node[0] == '()' else written
