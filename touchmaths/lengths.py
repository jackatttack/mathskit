"""Lengths as linear expressions in one letter: 2x + 1, x, 7.

Role: clean · Part of: touchmaths/questions · Pure

A length is a dict {letter: coefficient, '': constant}: {'x': 2, '': 1}
is 2x + 1. A zero part is left out, so {} is nought. Every function
returns a new value and never changes its input.

    make(2, 1)                 {'x': 2, '': 1}
    add(a, b), subtract(a, b)  2x + 1 and x + 3 -> 3x + 4
    value(length, {'x': 4})    the number it is worth once x is known
    pieces(length)             its label piece by piece, for the stage:
                               [{tex: '2x', family: 'x1'},
                                {tex: '+', family: 'op'},
                                {tex: '1', family: ''}]
    text(length)               '2x + 1', '12 - 2x' (TeX and algebrakit's
                               reader both take it)

family names match algebrakit's like-term families (x1 is x, x2 would be
x squared), so a piece keeps its colour from the question to the board.
"""


def make(coefficient=0, constant=0, letter='x'):
    length = {}
    if coefficient:
        length[letter] = coefficient
    if constant:
        length[''] = constant
    return length


def add(first, second):
    total = dict(first)
    for key, amount in second.items():
        total[key] = total.get(key, 0) + amount
    return {key: amount for key, amount in total.items() if amount}


def subtract(first, second):
    return add(first, {key: -amount for key, amount in second.items()})


def value(length, known):
    """What the length is worth; known maps letters to numbers."""
    return sum(amount * (known[key] if key else 1) for key, amount in length.items())


def has_letter(length):
    return any(key for key in length)


def ordered(length):
    """(letter, amount) pairs: letters alphabetically, the number last;
    but when every letter is taken away and the number is positive, the
    number first, as it is written: 12 - 2x, not -2x + 12."""
    letters = sorted(key for key in length if key)
    pairs = [(key, length[key]) for key in letters]
    if '' in length:
        if length[''] > 0 and pairs and all(amount < 0 for _, amount in pairs):
            return [('', length[''])] + pairs
        pairs.append(('', length['']))
    return pairs


def term_tex(letter, amount):
    if not letter:
        return str(amount)
    if amount == 1:
        return letter
    if amount == -1:
        return '-' + letter
    return '%d%s' % (amount, letter)


def pieces(length):
    made = []
    for index, (letter, amount) in enumerate(ordered(length)):
        if index:
            made.append({'tex': '+' if amount > 0 else '-', 'family': 'op'})
            amount = abs(amount)
        made.append({'tex': term_tex(letter, amount), 'family': letter + '1' if letter else ''})
    return made or [{'tex': '0', 'family': ''}]


def text(length):
    return ' '.join(piece['tex'] for piece in pieces(length))


def bracketed(length):
    """text(), in brackets when it has more than one term."""
    if len(ordered(length)) > 1:
        return '(%s)' % text(length)
    return text(length)
