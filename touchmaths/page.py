"""touchmaths pages: a question stage for an editorkit.web page.

Role: present · Part of: touchmaths/stage

    tile = tiles.Cards(window, extra_css=page.page_extras())
    cards_page.prose(page.question_html(question))

page_extras() is algebrakit's extras (KaTeX, the board's CSS and scripts)
followed by the stage's own CSS and script, with the same style-tag trick
(algebrakit/page.py explains it). Built once per run and cached.

question_html() carries the question as JSON, plus board: the algebrakit
board shape it ends on. web/stage.js finds every data-tm-question element
by itself and plays it, then puts a data-ak-board element in the page,
which algebrakit's board.js picks up. Python only ever sends HTML.

No editorkit import here, so tests run anywhere.
"""
import html
import json
import os
import re

from . import kits

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, 'web')

STYLES = ('stage.css', 'ask.css')
# The stage core first, then the step kinds that register with it.
SCRIPTS = ('stage.js', 'ask.js', 'chips.js', 'figure.js', 'ratio.js', 'sequence.js', 'choose.js')

_cached = None


def page_extras():
    """extra_css for a page that shows touchmaths questions (cached)."""
    global _cached
    if _cached is None:
        _, board_page = kits.algebrakit()
        css_parts = [board_look(board_page)] + [board_page.read_text(WEB, name) for name in STYLES]
        js_parts = [board_page.safe_script(board_page.read_text(WEB, name)) for name in SCRIPTS]
        num_page = kits.numberkit()
        if num_page is not None:
            num_css, num_js = num_page.board_assets()
            css_parts.append(num_css)
            js_parts.append(num_js)
        css = '\n'.join(css_parts)
        js = '\n;\n'.join(js_parts)
        _cached = '%s\n%s\n</style><script>%s</script><style>' % (board_page.page_extras(), css, js)
    return _cached


# algebrakit's colour knobs live on .ak-board in its board.css.
LOOK_RULE = re.compile(r'\.ak-board\s*\{([^}]*--ak-[^}]*)\}')


def board_look(board_page):
    """algebrakit's colour knobs (--ak-letter, --ak-number...) for the stage
    too, read from its board.css so the colours keep one home and a piece
    looks the same in the question and on the board."""
    match = LOOK_RULE.search(board_page.read_text(board_page.WEB, 'board.css'))
    return '.tm-stage { %s }' % match.group(1) if match else ''


def board_shape(question):
    """The algebrakit board a question lands on, from its board spec
    (contracts.py): the equation read with its letters, then a subject
    board and letter colours when the spec asks."""
    return shape_of(question['board'])


def shape_of(spec):
    """One board spec -> a live board shape (None when it cannot be read)."""
    if spec.get('kind') == 'number':
        return dict(spec)
    if spec.get('kind') != 'algebra':
        raise ValueError('No board of kind %r yet' % spec.get('kind'))
    equations, _ = kits.algebrakit()
    shape = equations.read(spec['equation'], letters=spec.get('letters'))
    if shape is None:
        return None
    if spec.get('subject'):
        shape['subject'] = spec['subject']
        shape['goal'] = 'subject'
    if spec.get('colours'):
        shape['colours'] = spec['colours']   # letters keep their question colours
    if spec.get('simplest'):
        shape['simplest'] = True             # solved only once worked right out (perimeter's working)
    if spec.get('positive'):
        shape['positive'] = True             # lengths: the board may square root
    if spec.get('lead'):
        shape['lead'] = spec['lead']           # the question's letter (n, p...) takes x's colours
    if spec.get('names'):
        shape['names'] = spec['names']       # S drawn as sin 30, with its value on a tap
        shape['values'] = spec.get('values') or {}
    return shape


def question_html(question):
    data = dict(question, board=board_shape(question))
    # A step with its own board (a question with two) carries its shape.
    data['script'] = [dict(step, board=shape_of(step['board'])) if step.get('board') else step
                      for step in question['script']]
    return '<div class="tm-question" data-tm-question="%s"></div>' % html.escape(
        json.dumps(data), quote=True)
