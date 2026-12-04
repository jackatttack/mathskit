"""A trig ratio on the board that waits for its angle: sin θ, cos C.

Role: clean · Part of: touchmaths/questions · Pure

    waiting('sin')                     the board's name for the letter before
                                       the angle goes in: {tex: '\\sin\\theta', text}
    angle_chip('S', 'sin', 30, (1, 2)) the chip the student drags onto it

The student places every value (docs/DESIGN_2026-12-03.txt), the angle
included: the board starts as sin θ = O/H, the angle 30° is a chip like
the lengths, and dropping it on sin θ makes sin 30° (algebrakit's name
move); a tap then puts in its value, 1/2. trig.py and nonright.py use it.

A chip here carries, beyond chips.js's {letter, n, d, tex}:
    face    the TeX on the chip: θ = 30°
    key     the figure label it flies out of (the angle carries chip: key)
    name    what the letter becomes: {tex, text, value: {n, d}, label}
"""

# ---- Settings (editable) --------------------------------------------------
ANGLE_TEX = '\\theta'          # the angle's letter in a right-angled triangle
ANGLE_TEXT = 'θ'
ANGLE_KEY = 'angle'            # the figure's angle label carries data-tm-chip = this


def waiting(function, angle_tex=ANGLE_TEX, angle_text=ANGLE_TEXT):
    """The named letter's board name before its angle: sin θ."""
    return {'tex': '\\%s %s' % (function, angle_tex), 'text': '%s %s' % (function, angle_text)}


def given(function, degrees):
    """TeX for the function at the angle: \\sin 30^{\\circ}."""
    return '\\%s %d^{\\circ}' % (function, degrees)


def angle_chip(letter, function, degrees, value, angle_tex=ANGLE_TEX, angle_text=ANGLE_TEXT):
    """The angle as a chip for the named letter: dropped on sin θ it makes
    sin 30°, worth value (n, d) on a tap."""
    return {'letter': letter, 'n': degrees, 'd': 1, 'tex': '%d^{\\circ}' % degrees,
            'face': '%s = %d^{\\circ}' % (angle_tex, degrees), 'key': ANGLE_KEY,
            'name': {'tex': given(function, degrees), 'text': '%s %d°' % (function, degrees),
                     'value': {'n': value[0], 'd': value[1]},
                     'label': '%s = %d°' % (angle_text, degrees)}}
