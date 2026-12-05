"""The check at the end of a question: the answer put back into its equation.

Role: clean · Part of: touchmaths/questions · Pure

    caption(question) -> HTML for the check step, or None when there is
                         nothing to put back (an answer in terms of y)
    substituted(equation, values) -> (TeX with the numbers in, left, right)

Every question ends on a board; once it is solved the student checks the
answer by putting it back (docs/DESIGN_2026-12-03.txt, the CHECK phase):

    Put x = 7 back in:  2 x 7 + 5 + 2 x 7 + 5 = 38   38 = 38 ✓

The numbers are the question's own: its chips for the last board (an angle
chip brings its ratio, 1/2), and the answer for the letter found. The
equation is read here with a small reader (numbers, letters, implied
products like 2ab and 180(n - 2), powers, / and brackets), so the same
check works for every set. raise BadCheck when the two sides differ: the
smokes call caption() on thousands of questions, so a wrong answer anywhere
shows up there.
"""
import html
from fractions import Fraction

# ---- Settings (editable) --------------------------------------------------
TICK = '✓'
LEAD = 'Put %s back in:'


class BadCheck(ValueError):
    """The answer does not satisfy the equation (a generator bug)."""


# ---- Reading an equation ----------------------------------------------------
# A node is ('num', Fraction) | ('var', letter) | ('neg', node) |
# (op, left, right) for '+', '-', '*', '/', '^' ('*' also for 2x).

def parse(text):
    tokens = tokenise(text)
    node, at = sum_(tokens, 0)
    if at != len(tokens):
        raise ValueError('cannot read %r' % text)
    return node


def tokenise(text):
    tokens, at = [], 0
    while at < len(text):
        c = text[at]
        if c.isspace():
            at += 1
        elif c.isdigit():
            end = at
            while end < len(text) and text[end].isdigit():
                end += 1
            tokens.append(('num', Fraction(int(text[at:end]))))
            at = end
        elif c.isalpha():
            tokens.append(('var', c))
            at += 1
        elif c in '+-*/^()':
            tokens.append((c, None))
            at += 1
        else:
            raise ValueError('cannot read %r in %r' % (c, text))
    return tokens


def sum_(tokens, at):
    node, at = product(tokens, at)
    while at < len(tokens) and tokens[at][0] in '+-':
        op = tokens[at][0]
        right, at = product(tokens, at + 1)
        node = (op, node, right)
    return node, at


def product(tokens, at):
    if at < len(tokens) and tokens[at][0] == '-':
        inner, at = product(tokens, at + 1)
        return ('neg', inner), at
    node, at = power(tokens, at)
    while at < len(tokens):
        kind = tokens[at][0]
        if kind in '*/':
            right, at = power(tokens, at + 1)
            node = (kind, node, right)
        elif kind in ('num', 'var', '('):      # an implied product: 2x, ab, 180(n - 2)
            right, at = power(tokens, at)
            node = ('*', node, right)
        else:
            break
    return node, at


def power(tokens, at):
    node, at = atom(tokens, at)
    if at < len(tokens) and tokens[at][0] == '^':
        exponent, at = atom(tokens, at + 1)
        node = ('^', node, exponent)
    return node, at


def atom(tokens, at):
    kind, value = tokens[at]
    if kind == '(':
        node, at = sum_(tokens, at + 1)
        return ('()', node), at + 1
    return (kind, value), at + 1


# ---- Working it out, and writing it with the numbers in --------------------

def evaluate(node, values):
    kind = node[0]
    if kind == 'num':
        return node[1]
    if kind == 'var':
        return values[node[1]]
    if kind == 'neg':
        return -evaluate(node[1], values)
    if kind == '()':
        return evaluate(node[1], values)
    a, b = evaluate(node[1], values), evaluate(node[2], values)
    if kind == '+':
        return a + b
    if kind == '-':
        return a - b
    if kind == '*':
        return a * b
    if kind == '/':
        return a / b
    return a ** int(b)


def number_tex(value):
    value = Fraction(value)
    if value.denominator == 1:
        return str(value.numerator)
    sign = '-' if value < 0 else ''
    return '%s\\frac{%d}{%d}' % (sign, abs(value.numerator), value.denominator)


def tex(node, values, colours):
    kind = node[0]
    if kind == 'num':
        return number_tex(node[1])
    if kind == 'var':
        shown = number_tex(values[node[1]])
        if values[node[1]] < 0:
            shown = '(%s)' % shown
        colour = colours.get(node[1])
        return '\\textcolor{%s}{%s}' % (colour, shown) if colour else shown
    if kind == 'neg':
        return '-' + tex(node[1], values, colours)
    if kind == '()':
        return '(%s)' % tex(node[1], values, colours)
    left, right = tex(node[1], values, colours), tex(node[2], values, colours)
    if kind == '/':
        return '\\frac{%s}{%s}' % (bare(node[1], left), bare(node[2], right))
    if kind == '^':
        return '%s^{%s}' % (left, right)
    if kind == '*':
        return '%s \\times %s' % (left, right)
    return '%s %s %s' % (left, kind, right)


def bare(node, written):
    """Brackets round a whole top or bottom are not needed in \\frac."""
    return written[1:-1] if node[0] == '()' else written


def substituted(equation, values, colours=None):
    """(TeX of the equation with the numbers in, left value, right value)."""
    left_text, right_text = equation.split('=')
    left, right = parse(left_text), parse(right_text)
    colours = colours or {}
    written = '%s = %s' % (tex(left, values, colours), tex(right, values, colours))
    return written, evaluate(left, values), evaluate(right, values)


# ---- The check step for a question ------------------------------------------

def known_values(question):
    """Every letter's number on the last board: its chips (an angle chip
    gives its ratio's value) and the answer for the letter found."""
    chips = question.get('chips') or []
    boards = [chip.get('board') for chip in chips if chip.get('board')]
    last = max(boards) if boards else None
    values = {}
    for chip in chips:
        if chip.get('board') and chip.get('board') != last:
            continue
        if chip.get('name'):
            value = chip['name']['value']
            values[chip['letter']] = Fraction(value['n'], value.get('d', 1))
        else:
            values[chip['letter']] = Fraction(chip['n'], chip.get('d', 1))
    return values


def unknown_letter(question, values):
    if question.get('target'):
        return question['target']
    letters = [letter for letter in question['board'].get('letters', '') if letter not in values]
    return letters[0] if len(letters) == 1 else None


def caption(question):
    """The check step's caption, or None when there is no number to put back."""
    answer = question.get('answer')
    if answer is None or question['board'].get('kind', 'algebra') != 'algebra' or question['board'].get('subject'):
        return None
    values = known_values(question)
    letter = unknown_letter(question, values)
    if not letter:
        return None
    values[letter] = Fraction(str(answer))
    colours = question.get('colours') or {}
    written, left, right = substituted(question['board']['equation'], values, colours)
    if left != right:
        raise BadCheck('%s: %s = %s does not hold (%s = %s)'
                       % (question['id'], question['board']['equation'], left, letter, answer))
    found = '%s = %s' % (('\\textcolor{%s}{%s}' % (colours[letter], letter)) if letter in colours else letter,
                         number_tex(values[letter]))
    return '%s<br>%s &nbsp;\u2192&nbsp; %s %s' % (LEAD % maths(found), maths(written),
                                               maths('%s = %s' % (number_tex(left), number_tex(right))), TICK)


def maths(source):
    return '<span data-tex="%s"></span>' % html.escape(str(source), quote=True)
