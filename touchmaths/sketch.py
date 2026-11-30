"""Sketched shapes: figures in a good proportion, not to scale.

Role: clean · Part of: touchmaths/questions · Pure

A figure drawn to scale can come out as a sliver (a 9, 40, 41 triangle),
too thin for its labels and names. A sketch keeps the order of the
lengths (the longer side still looks longer) but squeezes their ratio
into SHAPE, as exam diagrams do; the statement then says NOTE.

    ratio(length, base)   # length / base, held between SHAPE's ends
"""

# ---- Settings (editable) --------------------------------------------------
SHAPE = (0.65, 1.6)       # the narrowest and widest a length may be, against its base
NOTE = '<span class="tm-note">Not drawn accurately</span>'


def ratio(length, base, shape=SHAPE):
    """length against base for drawing: their true ratio, held inside shape."""
    low, high = shape
    return min(high, max(low, length / base))
