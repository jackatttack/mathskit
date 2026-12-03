"""Sequence questions: the nth term of a linear sequence, and using it.

Role: clean · Part of: touchmaths/questions · Pure

    question(rng, kind='up') -> a question dict (contracts.py)

kinds:
    up        5, 8, 11, 14, ...: find the nth term (d positive)
    down      20, 17, 14, 11, ...: find the nth term (d negative: 23 - 3n)
    term      find the nth term, then a far term (the 20th): a second board
    which     find the nth term, then which term a number is: a second board

The steps: the terms over their positions (n = 1, 2, 3...), the hops
between terms showing the difference (d, web/sequence.js), T = dn + c
falling onto the board, and d, n = 1 and the first term as chips. The
board finds c; then the nth term is said (say). term and which go on to a
second board, the nth term itself, with one more chip.

Linear only: a quadratic sequence's second differences need numberkit's
halving, so they wait.

Beyond contracts.py, a question has:
    sequence     the terms shown: [5, 8, 11, 14]
    d, c         the difference and the number added: the nth term is dn + c
    rule         the nth term as text: '3n + 2', '23 - 3n'
    chips        [{letter, n, d, tex, key, board}]
    colours      {T, d, n, c: colour}
    target       the letter the last board finds; answer its value
"""
import html

from . import lengths

# ---- Settings (editable) --------------------------------------------------
SHOWN = 4                             # terms shown before the dots
STEPS = range(2, 10)                  # the size of d (1 makes n + c: too easy to see)
STARTS = range(-5, 21)                # the first term
FAR_TERMS = (10, 12, 15, 20, 25, 50, 100)   # term: the term to find
WHICH_TERMS = range(8, 41)            # which: the position whose term is asked about
COLOURS = {'T': '#3fb950', 'd': '#f778ba', 'n': '#58a6ff', 'c': '#e3b341'}

# ---- Rules (do not tune) ---------------------------------------------------
KINDS = ('up', 'down', 'term', 'which')
FORMULA = 'T = dn + c'


def question(rng, kind='up'):
    if kind not in KINDS:
        raise ValueError('No sequence question %r; try one of %s' % (kind, ', '.join(KINDS)))
    # term goes down now and then too; which stays going up, so the number
    # asked about is a sensible one.
    d = rng.choice(STEPS) * (-1 if kind == 'down' or (kind == 'term' and rng.random() < 0.3) else 1)
    first = rng.choice(STARTS)
    if d < 0:
        first = rng.choice(range(15, 41))     # going down from somewhere worth going down from
    c = first - d
    terms = [first + d * place for place in range(SHOWN)]
    rule = lengths.text(lengths.make(d, c, letter='n'))
    colours = dict(COLOURS)
    chips = [chip('d', d, 'd'), chip('n', 1, 'n'), chip('T', first, 'T')]
    word = 'up' if d > 0 else 'down'
    script = [
        {'kind': 'question'},
        {'kind': 'hops', 'label': ('+%d' % d) if d > 0 else '−%d' % -d, 'chip': 'd',
         'caption': 'It goes %s by %d each time, so %s' % (word, abs(d), maths(coloured('d = %d' % d)))},
        {'kind': 'drop', 'from': 'formula', 'board': board_spec(FORMULA, 'Tcdn'),
         'caption': 'The first term: %s. Drag %s, %s and %s onto their letters, then find %s'
                    % (maths(coloured('n = 1')), maths(coloured('d')), maths(coloured('n')),
                       maths(coloured('T')), maths(coloured('c')))},
        {'kind': 'chips', 'of': 1} if kind in ('term', 'which') else {'kind': 'chips'},
        {'kind': 'solve', 'answer': c, 'caption': 'Find %s' % maths(coloured('c'))},
        {'kind': 'say', 'show': 'rule', 'caption': 'So the nth term is %s' % maths(coloured_rule(rule))},
    ]
    ask = 'Find the nth term of this sequence.'
    target, answer, board = 'c', c, board_spec(FORMULA, 'Tcdn')
    if kind == 'term':
        place = rng.choice(FAR_TERMS)
        value = d * place + c
        ask = 'Find the nth term of this sequence, then the %s term.' % ordinal(place, chip='n%d' % place)
        chips.append(dict(chip('n', place, 'n%d' % place), board=2))
        script += [{'kind': 'drop', 'from': 'rule', 'board': board_spec('T = ' + rule, 'Tn'),
                    'caption': 'Put %s into the nth term' % maths(coloured('n = %d' % place))},
                   {'kind': 'chips', 'of': 2}]
        target, answer, board = 'T', value, board_spec('T = ' + rule, 'Tn')
    elif kind == 'which':
        place = rng.choice(WHICH_TERMS)
        value = d * place + c
        ask = ('Find the nth term of this sequence. Which term is %s?'
               % maths(value, chip='T%d' % value))
        chips.append(dict(chip('T', value, 'T%d' % value), board=2))
        script += [{'kind': 'drop', 'from': 'rule', 'board': board_spec('T = ' + rule, 'Tn'),
                    'caption': 'Put %s into the nth term, then find %s'
                               % (maths(coloured('T = %d' % value)), maths(coloured('n')))},
                   {'kind': 'chips', 'of': 2}]
        target, answer, board = 'n', place, board_spec('T = ' + rule, 'Tn')
    if kind in ('term', 'which'):
        for item in chips[:3]:
            item['board'] = 1
    later = '<span class="tm-later" data-tm-rule data-tex="%s"></span>' % html.escape(
        '\\displaystyle ' + coloured_rule('T = ' + rule), quote=True)
    return {
        'id': 'sequences.%s' % kind,
        'topic': 'sequence',
        'sequence': terms,
        'd': d,
        'c': c,
        'rule': rule,
        'chips': chips,
        'colours': colours,
        'target': target,
        'statement': ('%s<br>%s<br><span class="tm-later" data-tm-formula data-tex="%s"></span>%s'
                      % (ask, table(terms), html.escape('\\displaystyle ' + coloured(FORMULA), quote=True),
                         '<br>' + later)),
        'answer': answer,
        'script': script,
        'board': board,
    }


# ---- Pieces ------------------------------------------------------------------

def board_spec(equation, letters):
    return {'kind': 'algebra', 'equation': equation, 'letters': letters, 'colours': dict(COLOURS)}


def chip(letter, value, key):
    return {'letter': letter, 'n': value, 'd': 1, 'tex': str(value), 'key': key}


def table(terms):
    """The terms over their positions, a cell each: the first term and the
    first position carry chips (T and n), the hops are drawn above."""
    def cell(text, cls, extra=''):
        return '<span class="%s"%s>%s</span>' % (cls, extra, text)
    top = [cell(maths(coloured('T')), 'tm-seq-key')]
    top += [cell(maths(str(term).replace('-', '−')), 'tm-seq-t',
                 ' data-tm-term="%d"%s' % (place + 1, ' data-tm-chip="T"' if place == 0 else ''))
            for place, term in enumerate(terms)]
    top.append(cell('…', 'tm-seq-t tm-seq-more'))
    bottom = [cell(maths(coloured('n')), 'tm-seq-key')]
    bottom += [cell(str(place + 1), 'tm-seq-n', ' data-tm-chip="n"' if place == 0 else '')
               for place in range(len(terms))]
    bottom.append(cell('', 'tm-seq-n tm-seq-more'))
    return ('<span class="tm-seq"><span class="tm-seq-row">%s</span><span class="tm-seq-row">%s</span></span>'
            % (''.join(top), ''.join(bottom)))


def ordinal(place, chip=None):
    ending = 'th' if 10 <= place % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(place % 10, 'th')
    extra = ' data-tm-chip="%s"' % chip if chip else ''
    return '<span%s>%d%s</span>' % (extra, place, ending)


def coloured(text):
    """TeX with T, d, n and c in their colours."""
    return ''.join('\\textcolor{%s}{%s}' % (COLOURS[character], character) if character in COLOURS
                   else character for character in text)


def coloured_rule(text):
    """The nth term with n coloured (and T, when it is written T = ...)."""
    return coloured(text)


def maths(source, chip=None):
    extra = ' data-tm-chip="%s"' % chip if chip else ''
    return '<span data-tex="%s"%s></span>' % (html.escape(str(source), quote=True), extra)
