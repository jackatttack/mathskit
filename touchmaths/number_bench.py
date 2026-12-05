"""Number workbench set: free-flowing 2D numberkit boards inside touchmaths.

Role: clean · Part of: touchmaths/sets · Pure

    number_bench.question(rng, kind) -> question dict (contracts.py)

Four starter slices on numberkit's 2D workbench:
  free         open sandbox: drag above/below to make fractions, onto to multiply, beside to add
  fractions    add two fractions with different bottoms using visuals and scaling
  percentages  find a percentage of an amount in pieces (100% <-> amount)
  ratios       scale and combine linked parts from a ratio visual
"""

PCT_CASES = (
    (35, 240, 84),
    (15, 160, 24),
    (35, 120, 42),
    (45, 200, 90),
    (25, 160, 40),
    (60, 150, 90),
)

FRAC_CASES = (
    ((1, 2), (1, 3), (5, 6)),
    ((1, 2), (1, 5), (7, 10)),
    ((2, 3), (1, 6), (5, 6)),
    ((1, 4), (1, 3), (7, 12)),
)

RATIO_CASES = (
    ([2, 3], 35, 2, 14),
    ([3, 4], 42, 3, 18),
    ([2, 5], 35, 2, 10),
    ([1, 4], 40, 4, 32),
)


def question(rng, kind):
    if kind == 'free':
        board = {
            'kind': 'number',
            'tiles': [
                {'kind': 'value', 'n': 5, 'd': 1, 'x': 22, 'y': 28},
                {'kind': 'value', 'n': 7, 'd': 1, 'x': 48, 'y': 28},
                {'kind': 'value', 'n': 6, 'd': 1, 'x': 74, 'y': 28},
                {'kind': 'value', 'n': 10, 'd': 1, 'x': 34, 'y': 68},
                {'kind': 'value', 'n': 12, 'd': 1, 'x': 66, 'y': 68},
            ],
        }
        return {
            'id': 'number.free',
            'topic': 'number',
            'statement': (
                'Free number workbench. Drag a piece <b>above/below</b> another for a fraction, '
                '<b>onto the middle</b> to multiply, or <b>beside</b> to add. Tap <b>+</b> to spawn any number.'
            ),
            'script': [
                {'kind': 'board', 'caption': 'Explore freely — tap any piece for actions, or + to spawn.'},
            ],
            'board': board,
            'answer': None,
        }

    if kind == 'fractions':
        (a_n, a_d), (b_n, b_d), (g_n, g_d) = rng.choice(FRAC_CASES)
        board = {
            'kind': 'number',
            'tiles': [
                {'kind': 'value', 'n': a_n, 'd': a_d, 'x': 30, 'y': 48, 'visual': True},
                {'kind': 'value', 'n': b_n, 'd': b_d, 'x': 70, 'y': 48, 'visual': True},
            ],
            'goal': {'kind': 'value', 'n': g_n, 'd': g_d},
        }
        return {
            'id': 'number.fractions.%d_%d_plus_%d_%d' % (a_n, a_d, b_n, b_d),
            'topic': 'number',
            'statement': 'Work out <span data-tex="\\frac{%d}{%d} + \\frac{%d}{%d}"></span>.' % (a_n, a_d, b_n, b_d),
            'script': [
                {'kind': 'board', 'caption': 'Tap each fraction to match the bottoms, then drag one beside the other.'},
            ],
            'board': board,
            'answer': None,
        }

    if kind == 'percentages':
        pct, total, target = rng.choice(PCT_CASES)
        board = {
            'kind': 'number',
            'tiles': [
                {
                    'kind': 'pair',
                    'left': {'n': 100, 'd': 1, 'unit': '%'},
                    'right': {'n': total, 'd': 1, 'unit': '£'},
                    'x': 50, 'y': 30, 'visual': True,
                },
            ],
            'goal': {
                'kind': 'pair',
                'left': {'n': pct, 'd': 1, 'unit': '%'},
                'right': {'n': target, 'd': 1, 'unit': '£'},
            },
        }
        return {
            'id': 'number.percentages.%d_of_%d' % (pct, total),
            'topic': 'number',
            'statement': 'Find <span data-tex="%d\\%%"></span> of <span data-tex="£%d"></span> in pieces.' % (pct, total),
            'script': [
                {'kind': 'board', 'caption': 'Tap the piece to scale off chunks (÷10, ÷2, ×3…), then drag pieces beside each other to combine.'},
            ],
            'board': board,
            'answer': None,
        }

    if kind == 'ratios':
        parts, total, want_parts, want_val = rng.choice(RATIO_CASES)
        sum_parts = sum(parts)
        board = {
            'kind': 'number',
            'tiles': [
                {'kind': 'ratio', 'parts': parts, 'x': 30, 'y': 30, 'visual': True},
                {
                    'kind': 'pair',
                    'left': {'n': sum_parts, 'd': 1, 'unit': 'parts'},
                    'right': {'n': total, 'd': 1, 'unit': '£'},
                    'x': 66, 'y': 64,
                },
            ],
            'goal': {
                'kind': 'pair',
                'left': {'n': want_parts, 'd': 1, 'unit': 'parts'},
                'right': {'n': want_val, 'd': 1, 'unit': '£'},
            },
        }
        return {
            'id': 'number.ratios.%s_of_%d' % ('_'.join(str(p) for p in parts), total),
            'topic': 'number',
            'statement': 'Share <span data-tex="£%d"></span> in the ratio <span data-tex="%s"></span>. Find the share of <span data-tex="%d"></span> parts.' % (
                total, ' : '.join(str(p) for p in parts), want_parts),
            'script': [
                {'kind': 'board', 'caption': 'Find 1 part first, then scale or combine pieces to build the share.'},
            ],
            'board': board,
            'answer': None,
        }

    raise ValueError('Unknown number_bench kind %r' % kind)
