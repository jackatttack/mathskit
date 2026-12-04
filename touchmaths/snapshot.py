"""A question as a small Typst page: the statement and the figure, colour
coded, cropped to fit. The lab's Copy button turns it into a PNG on the
clipboard (clipboard.py), ready to paste into GoodNotes.

Role: present · Part of: touchmaths/snapshot · Pure

    question_typst(question, figure=None) -> Typst source

figure is what the page reports (web/stage.js TouchStage.snapshot): the
figure's frame in drawing units, where each label landed (a box in drawing
units), the label font size and the figure's width on screen, and the
leader lines of angle labels placed outside. With it the copy puts every
label exactly where the screen has it; without it (tests, no page) labels
sit at simple default spots.

Only what the question states is drawn: the shape, its marks, the given
labels. Nothing a later step adds (names, working, hidden formulas), so a
copy taken mid-question is still the question.

Text goes in as Typst strings (#"..."), so nothing in it is read as markup;
maths goes through tex_to_typst, a converter for the TeX touchmaths writes.
Every coloured piece is a #kN[...] call, one function per colour, so no
comma ever sits inside a maths argument.
"""
import html
import math
import re
from html.parser import HTMLParser

# ---- Look (editable) -------------------------------------------------------------
PAPER = '#FFFFFF'
INK = '#1F2430'
MUTED = '#5E5870'
LETTER = '#2F81F7'          # letters with no colour of their own (x, y)
NUMBER = '#E8762B'          # every number
FIGURE_INK = '#3B3747'
FIGURE_FILL = '#EEE8F6'
FONT, MATH_FONT = 'Fira Sans', 'Fira Math'
TEXT_PT = 11                # the statement
LABEL_PT = 10               # figure labels: the figure is sized so labels sit as on screen
MARGIN_PT = 9
WIDEST_PT = 300             # the page never wider than this (plus margins)
NARROWEST_PT = 140
FIGURE_PT = 200             # the figure's width when the page did not report one
CHAR_PT = 5.6               # rough width of a character at TEXT_PT, to size the page
DARKEN = 0.78               # question colours are for a dark screen: darkened for white paper
LINE_PT, MARK_PT = 1.4, 1.0

# Drawing units, as web/figure.js draws them (keep in step with its Feel section).
ARC_RADIUS, RIGHT_ANGLE, RAY_ARC = 16, 13, 20
EXTEND, EXTERIOR_ARC, CHEVRON, CHEVRON_AT, TICK = 74, 28, 6, 0.78, 7
PAD_X, PAD_Y, PAD_ANGLES = 90, 46, 70
ARC_STEPS = 12


class SnapshotError(ValueError):
    """TeX or a question part the snapshot does not handle; the message says which."""


# ---- The page --------------------------------------------------------------------------
def question_typst(question, figure=None):
    colours = Colours(question.get('colours') or {})
    statement, text_width = statement_typst(question, colours)
    drawing, figure_width = ('', 0)
    if question.get('points') and question.get('sides'):
        drawing, figure_width = figure_typst(question, figure or {}, colours)
    width = max(NARROWEST_PT, min(WIDEST_PT, max(text_width, figure_width)))
    lines = [
        '#set page(width: %.1fpt, height: auto, margin: %gpt, fill: rgb("%s"))' % (width + 2 * MARGIN_PT, MARGIN_PT, PAPER),
        '#set text(font: "%s", size: %gpt, fill: rgb("%s"))' % (FONT, TEXT_PT, INK),
        '#show math.equation: set text(font: "%s")' % MATH_FONT,
        '#set par(leading: 0.7em)',
    ]
    lines += colours.definitions()
    lines.append(statement)
    if drawing:
        lines.append('#v(6pt)')
        lines.append(drawing)
    return '\n'.join(lines) + '\n'


# ---- Colours -----------------------------------------------------------------------------
def darker(colour, amount=DARKEN):
    value = colour.lstrip('#')
    if len(value) == 3:
        value = ''.join(c * 2 for c in value)
    channels = [int(value[i:i + 2], 16) for i in (0, 2, 4)]
    return '#%02X%02X%02X' % tuple(int(c * amount) for c in channels)


class Colours:
    """Hands out one Typst function per colour (#k0[...]) and knows each
    letter's colour: the question's own (darkened), else LETTER."""

    def __init__(self, letters):
        self.letters = {name: darker(hex_value) for name, hex_value in letters.items()}
        self.names = {}

    def call(self, colour):
        colour = colour.upper()
        if colour not in self.names:
            self.names[colour] = 'k%d' % len(self.names)
        return self.names[colour]

    def letter(self, name):
        return self.letters.get(name, LETTER)

    def definitions(self):
        return ['#let %s(body) = text(fill: rgb("%s"), body)' % (name, colour)
                for colour, name in self.names.items()]


# ---- TeX to Typst maths -------------------------------------------------------------------
FUNCTIONS = ('sin', 'cos', 'tan')
SYMBOLS = {'times': 'times', 'cdot': 'dot.op', 'div': 'div', 'pm': 'plus.minus', 'circ': 'degree',
           'circle': 'degree', 'degree': 'degree', 'quad': 'quad', ',': 'thin', ';': 'med', ' ': 'space',
           'pi': 'pi', 'theta': 'theta'}   # Greek letters (shapes.py writes answers in terms of \pi)
DROPPED = ('displaystyle', 'textstyle', 'left', 'right')
CHARACTERS = {'+': '+', '-': '-', '\u2212': '-', '=': '=', '(': '(', ')': ')', ',': ',', '<': '<',
              '>': '>', '/': 'slash', '.': '.', '\u2026': '...', '\u00b0': 'degree', '|': '|', '!': '!'}


def tex_to_typst(tex, colours, override=None):
    """Typst maths (no $ signs) for the TeX touchmaths writes."""
    return _Tex(tokenize(tex), colours).sequence(override)


def tokenize(tex):
    tokens, index = [], 0
    while index < len(tex):
        character = tex[index]
        if character == '\\':
            end = index + 1
            if end < len(tex) and tex[end].isalpha():
                while end < len(tex) and tex[end].isalpha():
                    end += 1
                tokens.append(('cmd', tex[index + 1:end]))
                index = end
            else:
                tokens.append(('cmd', tex[end] if end < len(tex) else ' '))
                index = end + 1
        elif character in '{}':
            tokens.append(('open' if character == '{' else 'close', character))
            index += 1
        elif character.isspace():
            index += 1
        else:
            tokens.append(('char', character))
            index += 1
    return tokens


class _Tex:
    def __init__(self, tokens, colours):
        self.tokens, self.at, self.colours = tokens, 0, colours

    def peek(self):
        return self.tokens[self.at] if self.at < len(self.tokens) else None

    def take(self):
        token = self.peek()
        self.at += 1
        return token

    def sequence(self, override, closing=False):
        out = ''
        while True:
            token = self.peek()
            if token is None:
                if closing:
                    raise SnapshotError('missing } in maths')
                return out.strip()
            if token[0] == 'close':
                if not closing:
                    raise SnapshotError('unmatched } in maths')
                self.at += 1
                return out.strip()
            piece = self.atom(override)
            if piece.startswith(('^', '_')):
                out = out.rstrip() + piece + ' '     # a script hangs on what is before it
            elif piece:
                out += piece + ' '

    def argument(self, override):
        token = self.take()
        if token is None:
            raise SnapshotError('a TeX command is missing its argument')
        if token[0] == 'open':
            return self.sequence(override, closing=True)
        self.at -= 1
        return self.atom(override)

    def raw(self):
        """The plain text of {...}: a colour, a class name."""
        if self.take() != ('open', '{'):
            raise SnapshotError('expected { in maths')
        text = ''
        while True:
            token = self.take()
            if token is None:
                raise SnapshotError('missing } in maths')
            if token[0] == 'close':
                return text
            text += token[1]

    def coloured(self, body, colour):
        return '#%s[$%s$]' % (self.colours.call(colour), body)

    def atom(self, override):
        kind, value = self.take()
        if kind == 'open':
            return self.sequence(override, closing=True)
        if kind == 'char':
            if value in '^_':
                body = self.argument(override)
                if value == '^' and body == 'degree':
                    return 'degree'
                return value + '(' + (body or '""') + ')'
            if value.isdigit():
                digits = value
                while self.peek() and self.peek()[0] == 'char' and (
                        self.peek()[1].isdigit() or (self.peek()[1] == '.' and self.next_is_digit())):
                    digits += self.take()[1]
                return self.coloured(digits, override or NUMBER)
            if value.isascii() and value.isalpha():
                return self.coloured(value, override or self.colours.letter(value))
            if value in CHARACTERS:
                return CHARACTERS[value]
            raise SnapshotError('maths character %r' % value)
        if value == 'textcolor':
            colour = self.raw()
            return self.argument(darker(colour) if colour.startswith('#') else override)
        if value == 'htmlClass' or value == 'htmlData':
            self.raw()
            return self.argument(override)
        if value in ('frac', 'dfrac', 'tfrac'):
            top, bottom = self.argument(override), self.argument(override)
            return 'frac(' + top + ', ' + bottom + ')'
        if value == 'sqrt':
            return 'sqrt(' + self.argument(override) + ')'
        if value in DROPPED:
            return ''
        if value in FUNCTIONS:
            return value
        if value in SYMBOLS:
            return SYMBOLS[value]
        raise SnapshotError('TeX command \\%s' % value)

    def next_is_digit(self):
        following = self.tokens[self.at + 1] if self.at + 1 < len(self.tokens) else None
        return following is not None and following[0] == 'char' and following[1].isdigit()


# ---- The statement -----------------------------------------------------------------------------
def text_typst(value):
    """Plain text as a Typst string: nothing in it is read as markup."""
    return '#"' + value.replace('\\', '\\\\').replace('"', '\\"') + '"'


class _Statement(HTMLParser):
    """Walks the statement's HTML: text, maths spans, line breaks, notes.
    Hidden parts (tm-later: shown by a later step) and the sequence table
    (drawn as a plain list instead) are left out."""

    def __init__(self, question, colours):
        super().__init__(convert_charrefs=True)
        self.question, self.colours = question, colours
        self.out, self.lines, self.line = [], [], 0
        self.stack = []              # per open tag: 'skip', 'note' or None

    def skipping(self):
        return 'skip' in self.stack

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = (attributes.get('class') or '').split()
        if tag == 'br':
            # A display formula is its own block already: no break after it.
            if not self.skipping() and not (self.out and self.out[-1].startswith('$ ')):
                self.out.append('#linebreak()')
                self.lines.append(self.line)
                self.line = 0
            return
        role = None
        if 'tm-later' in classes or self.skipping():
            role = 'skip'
        elif 'tm-seq' in classes:
            self.out.append(sequence_typst(self.question.get('sequence') or [], self.colours))
            self.line += 6 * len(self.question.get('sequence') or [])
            role = 'skip'
        elif 'tm-note' in classes:
            role = 'note'
        if role != 'skip' and 'data-tex' in attributes:
            tex = attributes['data-tex']
            display = 'data-tm-formula' in attributes or 'displaystyle' in tex
            body = tex_to_typst(tex, self.colours)
            self.out.append('$ %s $' % body if display else '$%s$' % body)
            self.line += visible_length(tex)
        if tag not in ('br', 'img', 'input'):
            self.stack.append(role)

    def handle_endtag(self, tag):
        if tag != 'br' and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        if self.skipping() or not data:
            return
        if 'note' in self.stack:
            self.out.append('#text(size: 9pt, fill: rgb("%s"))[%s]' % (MUTED, text_typst(data)))
        else:
            self.out.append(text_typst(data))
        self.line += len(data)

    def width(self):
        return max(self.lines + [self.line]) * CHAR_PT


def statement_typst(question, colours):
    """(Typst markup for the statement, its rough width in points)."""
    reader = _Statement(question, colours)
    reader.feed(question['statement'])
    reader.close()
    # Joined with nothing between: the text keeps its own spaces, and every
    # piece starts with # or $, so no piece reads into the one before.
    markup = ''.join(reader.out)
    markup = re.sub(r'(#linebreak\(\)\s*)+$', '', markup)
    return markup, reader.width()


def visible_length(tex):
    """Roughly how many characters a TeX string shows."""
    stripped = re.sub(r'\\(textcolor|htmlClass|htmlData)\{[^}]*\}', '', tex)
    stripped = re.sub(r'\\[a-zA-Z]+', 'x', stripped)
    return len(re.sub(r'[{}\s^_]', '', stripped)) + 1


def sequence_typst(terms, colours):
    pieces = [tex_to_typst(str(term), colours) for term in terms]
    return '$' + ', '.join(pieces) + ', ...$'


# ---- The figure -----------------------------------------------------------------------------
def figure_typst(question, figure, colours):
    """(Typst for the figure, its width in points). Drawing units become
    points through one scale, chosen so labels keep their size on screen
    relative to the shape."""
    frame = figure.get('frame') or default_frame(question)
    if figure.get('widthPx') and figure.get('fontPx'):
        width = figure['widthPx'] * LABEL_PT / float(figure['fontPx'])
    else:
        width = FIGURE_PT
    width = max(NARROWEST_PT, min(WIDEST_PT, width))
    scale = width / float(frame['width'])
    height = frame['height'] * scale

    def at(p):
        return '(%.2fpt, %.2fpt)' % ((p[0] - frame['minX']) * scale, (p[1] - frame['minY']) * scale)

    def segment(a, b, thickness=LINE_PT, dashed=False):
        stroke = '%gpt + rgb("%s")' % (thickness, FIGURE_INK)
        if dashed:
            stroke = '(paint: rgb("%s"), thickness: %gpt, dash: "dashed")' % (FIGURE_INK, thickness)
        return '  place(line(start: %s, end: %s, stroke: %s))' % (at(a), at(b), stroke)

    def arc(centre, first, second, radius):
        start = math.atan2(first[1], first[0])
        sweep = math.atan2(second[1], second[0]) - start
        while sweep > math.pi:
            sweep -= 2 * math.pi
        while sweep <= -math.pi:
            sweep += 2 * math.pi
        points = [(centre[0] + radius * math.cos(start + sweep * k / ARC_STEPS),
                   centre[1] + radius * math.sin(start + sweep * k / ARC_STEPS)) for k in range(ARC_STEPS + 1)]
        return [segment(a, b, MARK_PT) for a, b in zip(points, points[1:])]

    points = question['points']
    count = len(points)
    body = []
    if not question.get('open'):
        outline = [points[i] for i in question['outline']] if question.get('outline') else points
        body.append('  place(polygon(fill: rgb("%s"), stroke: none, %s))'
                    % (FIGURE_FILL, ', '.join(at(p) for p in outline)))
    for curve in question.get('curves') or []:      # circles and arcs (shapes.py)
        along = [points[i] for i in curve['points']]
        body += [segment(a, b, dashed=curve.get('dashed')) for a, b in zip(along, along[1:])]
    geometry = {}
    for side in question['sides']:
        a, b = points[side['a']], points[side['b']]
        dx, dy = b[0] - a[0], b[1] - a[1]
        size = math.hypot(dx, dy) or 1
        geometry[side['id']] = {'a': a, 'b': b, 'size': size, 't': (dx / size, dy / size), 'n': (dy / size, -dx / size)}
        body.append(segment(a, b, dashed=side.get('dashed')))
    marks = []
    if question.get('right_angle') is not None:
        marks.append((question['right_angle'], None, None))
    marks += [(m[0], m[1], m[2]) for m in question.get('right_marks') or []]
    for corner, toward, toward2 in marks:
        v = points[corner]
        before = points[toward if toward is not None else (corner + count - 1) % count]
        after = points[toward2 if toward2 is not None else (corner + 1) % count]
        u1, u2 = unit(v, before), unit(v, after)
        p1 = (v[0] + u1[0] * RIGHT_ANGLE, v[1] + u1[1] * RIGHT_ANGLE)
        p2 = (p1[0] + u2[0] * RIGHT_ANGLE, p1[1] + u2[1] * RIGHT_ANGLE)
        p3 = (v[0] + u2[0] * RIGHT_ANGLE, v[1] + u2[1] * RIGHT_ANGLE)
        body += [segment(p1, p2, MARK_PT), segment(p2, p3, MARK_PT)]
    for angle in question.get('angles') or []:
        v = points[angle['at']]
        if angle.get('rays'):
            a, b = points[angle['rays'][0]], points[angle['rays'][1]]
            body += arc(v, unit(v, a), unit(v, b), RAY_ARC)
        else:
            before, after = points[(angle['at'] + count - 1) % count], points[(angle['at'] + 1) % count]
            body += arc(v, unit(v, before), unit(v, after), ARC_RADIUS)
    for angle in question.get('exterior') or []:
        v, before, after = points[angle['at']], points[angle['before']], points[angle['after']]
        on, following = unit(before, v), unit(v, after)
        body.append(segment(v, (v[0] + on[0] * EXTEND, v[1] + on[1] * EXTEND), MARK_PT, dashed=True))
        body += arc(v, on, following, EXTERIOR_ARC)
    for side_id in question.get('parallel') or []:
        g = geometry[side_id]
        m = (g['a'][0] + g['t'][0] * g['size'] * CHEVRON_AT, g['a'][1] + g['t'][1] * g['size'] * CHEVRON_AT)
        tip = (m[0] + g['t'][0] * CHEVRON, m[1] + g['t'][1] * CHEVRON)
        for sign in (1, -1):
            back = (m[0] - g['t'][0] * CHEVRON + sign * g['n'][0] * CHEVRON,
                    m[1] - g['t'][1] * CHEVRON + sign * g['n'][1] * CHEVRON)
            body.append(segment(back, tip, MARK_PT))
    for side_id in question.get('ticks') or []:
        g = geometry[side_id]
        m = ((g['a'][0] + g['b'][0]) / 2, (g['a'][1] + g['b'][1]) / 2)
        body.append(segment((m[0] - g['n'][0] * TICK, m[1] - g['n'][1] * TICK),
                            (m[0] + g['n'][0] * TICK, m[1] + g['n'][1] * TICK), MARK_PT))
    placed = {item['id']: item['box'] for item in figure.get('labels') or []}
    leaders = {item['id']: item for item in figure.get('leaders') or []}
    for item in given_labels(question):
        if item['id'] in leaders:
            leader = leaders[item['id']]
            line = leader['line']
            body.append(segment((line[0], line[1]), (line[2], line[3]), MARK_PT))
        box = placed.get(item['id']) or default_box(question, item, geometry)
        x0, y0, x1, y1 = box
        body.append('  place(dx: %.2fpt, dy: %.2fpt, box(width: %.2fpt, height: %.2fpt, '
                    'align(center + horizon, text(size: %gpt)[%s])))'
                    % ((x0 - frame['minX']) * scale, (y0 - frame['minY']) * scale,
                       (x1 - x0) * scale, (y1 - y0) * scale, LABEL_PT, label_typst(item, colours)))
    drawing = '#align(center, box(width: %.2fpt, height: %.2fpt, {\n%s\n}))' % (width, height, '\n'.join(body))
    return drawing, width


def given_labels(question):
    """The labels the question states: given sides with words, given angles."""
    out = [side for side in question['sides'] if side.get('given') and side.get('pieces')]
    out += [dict(angle, angle=True) for angle in question.get('angles') or [] if angle.get('given')]
    out += [dict(angle, angle=True) for angle in question.get('exterior') or [] if angle.get('given')]
    return out


def label_typst(item, colours):
    pieces = []
    for piece in item['pieces']:
        family = piece.get('family') or ''
        if family == 'op':
            pieces.append(tex_to_typst(piece['tex'], colours, override=MUTED))
        else:
            pieces.append(tex_to_typst(piece['tex'], colours))
    maths = '$' + ' '.join(pieces) + '$'
    if item.get('angle'):
        maths += '#text(fill: rgb("%s"))[°]' % MUTED
    return maths


def unit(start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    size = math.hypot(dx, dy) or 1
    return dx / size, dy / size


def default_frame(question):
    xs = [p[0] for p in question['points']]
    ys = [p[1] for p in question['points']]
    pad = question.get('pad') or ([PAD_ANGLES] * 2 if question.get('angles') else [PAD_X, PAD_Y])
    return {'minX': min(xs) - pad[0], 'minY': min(ys) - pad[1],
            'width': max(xs) - min(xs) + 2 * pad[0], 'height': max(ys) - min(ys) + 2 * pad[1]}


def default_box(question, item, geometry):
    """A label's spot when the page did not report one: outside a side's
    middle, or inside an angle's corner."""
    width, height = 14 * max(1, sum(len(p['tex']) for p in item['pieces'])), 22
    if item.get('angle'):
        points, count = question['points'], len(question['points'])
        v = points[item['at']]
        before, after = points[(item['at'] + count - 1) % count], points[(item['at'] + 1) % count]
        u1, u2 = unit(v, before), unit(v, after)
        into = unit((0, 0), (u1[0] + u2[0], u1[1] + u2[1]))
        centre = (v[0] + into[0] * 36, v[1] + into[1] * 36)
    else:
        g = geometry[item['id']]
        mid = ((g['a'][0] + g['b'][0]) / 2, (g['a'][1] + g['b'][1]) / 2)
        centre = (mid[0] + g['n'][0] * 20, mid[1] + g['n'][1] * 20)
    return (centre[0] - width / 2, centre[1] - height / 2, centre[0] + width / 2, centre[1] + height / 2)


def plain(source):
    """Statement HTML as plain text (for tests and messages)."""
    return html.unescape(re.sub(r'<[^>]+>', ' ', source))
