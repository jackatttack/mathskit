"""The shape of a touchmaths question, and a check for it.

Role: contracts · Part of: touchmaths · Pure

Every set's generator makes questions in this shape; sets.make() checks
each one, and the smokes check thousands. A question:

    id          the generator and its choices: 'perimeter.l_shape.find_x'
    topic       the kind of question: 'perimeter', 'formula'
    set, level  which set and level drew it (sets.make adds these)
    statement   HTML; maths in <span data-tex="...">; a part that flies
                carries data-tm-<name> (data-tm-formula, data-tm-chip...)
    script      the steps the stage plays, a tap each: [{kind, ...}]
                (STEPS below says what each kind needs)
    board       what the question lands on:
                  {kind: 'algebra', equation: 'P = 2l + 2w', letters,
                   subject (optional: a subject board), colours (optional),
                   positive (optional: every letter a length, so the board
                   may square root), names and values (optional: a letter
                   drawn as something else, {S: {tex, text}}, worth
                   {S: {n, d}}: a tap puts the value in)}
    answer      the answer, or None when the board judges it
    colours     optional {letter: colour}, the same everywhere it shows
    angles      optional, for a figure: one per corner (angles.py)
    right_angle optional, for a figure: the corner to mark square
    right_marks optional: [[corner, toward, toward], ...] right angles not
                between a corner's own sides (a foot inside a side)
    open        optional, for a figure: part of a shape (sides, no fill)
    exterior    optional, for a figure: exterior angles {id, at, before,
                after, pieces, given}
    ticks       optional, for a figure: side ids with equal-side tick marks
    parallel    optional, for a figure: side ids with arrow marks
                (an angle with rays [point, point] sits between two lines)
    pad         optional, for a figure: [x, y] drawing units of room round
                the shape for labels (short labels: smaller, a bigger shape)

plus whatever its steps need, named in STEPS.

Phases (docs/DESIGN_2026-12-03.txt): a step may carry phase, one of
PHASES. Once any step does, every step must, in order: set up, substitute,
solve, check. A question with two boards runs them twice: a check-phase
step (carry, say) closes a round. The stage lights the phase in play
between Back and Forward. phases.py gives every set's steps their phases.

Asking: an ask step (or a ratio step with ask: true) is a question the teacher
puts to the student. He taps the answer they give; a wrong one says its
why (a teaching line) and Forward reveals the right one.

The script always ends the question on its board: a step that makes the
board (drop or board), and chips only after it. A question can have a
second board after a solve step: that step waits for the first board to be
solved, a carry step puts its answer on the figure, and the next drop
carries its own board spec (step 'board'); the question's board is the
last one. Chips name their board (chip 'board': 1, 2) and a chips step
brings one board's chips (step 'of': 1, 2).
"""

# kind: (what it does, fields the step needs, question keys it needs)
STEPS = {
    'question': ('the question as written; nothing moves', (), ()),
    'ask': ("a question the teacher puts to the student: options [{id, text, why}]; he taps their answer, "
            "a wrong one shows its why, the right one the reveal (optional)",
            ('prompt', 'options', 'answer'), ()),
    'figure': ('draw the shape; show the given side labels', (), ('points', 'sides')),
    'imply': ('bars slide a side worked out from others onto it (hold: its label waits for a working-out '
              'board and a carry)', ('side',), ('points', 'sides')),
    'gather': ('labels fly down into item + item + ... = total (items: label ids, default the sides)',
               ('caption',), ('sides', 'total', 'total_family')),
    'name': ('name sides (a, b, c) in their tones, with a caption; ask: the student taps them first',
             ('names', 'caption'), ('points', 'sides')),
    'ratio': ('SOH CAH TOA picks the ratio holding the two sides in play; the formula shows',
              ('use', 'sides', 'caption'), ()),
    'drop': ('a tagged part of the statement falls and becomes the board', ('from', 'caption'), ()),
    'chips': ('the given numbers come out of the question as chips', (), ('chips',)),
    'board': ('the line becomes the board', ('caption',), ()),
    'solve': ('wait for the board to be solved (starts by itself)', ('answer',), ()),
    'copy': ('a label flies onto an equal angle, which then shows', ('from', 'to', 'caption'), ('points',)),
    'trace': ('a shape (F, Z, C) drawn over the figure, marks lit, the rule as caption',
              ('lines', 'caption'), ('points',)),
    'split': ('diagonals from one corner split a polygon into triangles', ('from', 'caption'), ('points',)),
    'hops': ('hops between the terms of a sequence show the difference; the formula shows',
             ('label', 'caption'), ('sequence',)),
    'say': ('a caption after a board is solved, showing a tagged part of the statement (optional show)',
            ('caption',), ()),
    'carry': ("the board's answer flies onto a side label, the chip for the next board",
              ('side', 'key', 'tex', 'caption'), ('points', 'sides')),
    'check': ('the answer put back into the equation, as a caption (checks.py)', ('caption',), ()),
}
MAKES_BOARD = ('drop', 'board')
PHASES = ('setup', 'substitute', 'solve', 'check')
REQUIRED = ('id', 'topic', 'statement', 'script', 'board', 'answer')
BOARD_KINDS = ('algebra', 'number')


class BadQuestion(ValueError):
    """A question that does not fit the contract; the message says why."""


def check(question):
    """The question itself when it fits; else BadQuestion naming every problem."""
    problems = []
    missing = [key for key in REQUIRED if key not in question]
    if missing:
        raise BadQuestion('%s is missing %s' % (question.get('id', 'a question'), ', '.join(missing)))
    script = question['script']
    if not script:
        problems.append('the script is empty')
    board_at = None
    solved_at = None
    for index, step in enumerate(script):
        kind = step.get('kind')
        if kind not in STEPS:
            problems.append('step %d: no step kind %r (known: %s)' % (index, kind, ', '.join(STEPS)))
            continue
        _, fields, keys = STEPS[kind]
        for field in fields:
            if field not in step:
                problems.append('step %d (%s) needs %s' % (index, kind, field))
        for key in keys:
            if key not in question:
                problems.append('step %d (%s) needs the question to have %s' % (index, kind, key))
        if kind in MAKES_BOARD:
            if board_at is not None and (solved_at is None or solved_at < board_at):
                problems.append('step %d makes a second board with no solve step before it' % index)
            board_at = index
            spec = step.get('board')
            if spec is not None and (spec.get('kind') not in BOARD_KINDS or not spec.get('equation')):
                problems.append('step %d: its board needs kind %s and an equation'
                                % (index, ' or '.join(BOARD_KINDS)))
        if kind == 'solve':
            if board_at is None:
                problems.append('step %d waits for a board before there is one' % index)
            solved_at = index
        if kind == 'carry' and 'sides' in question:
            labelled = {item['id'] for key in ('sides', 'angles', 'exterior') for item in question.get(key, [])}
            if step.get('side') not in labelled:
                problems.append('step %d carries onto %r, which is not a side or angle' % (index, step.get('side')))
        if kind == 'chips' and board_at is None:
            problems.append('step %d brings chips before there is a board' % index)
        if kind == 'imply' and 'sides' in question:
            side = next((s for s in question['sides'] if s['id'] == step.get('side')), None)
            if side is None or not side.get('from'):
                problems.append('step %d implies %r, which is not a worked-out side' % (index, step.get('side')))
        if kind == 'gather' and step.get('items'):
            known = {item['id'] for item in question.get('sides', []) + question.get('angles', [])}
            strays = [item for item in step['items'] if item not in known]
            if strays:
                problems.append('step %d gathers %s, which are not sides or angles' % (index, ', '.join(strays)))
        if kind == 'ask':
            ids = [option.get('id') for option in step.get('options') or []]
            if len(ids) < 2:
                problems.append('step %d asks with fewer than two options' % index)
            if step.get('answer') not in ids:
                problems.append('step %d: its answer %r is not one of its options' % (index, step.get('answer')))
        if kind == 'ratio' and step.get('ask') and not step.get('prompt'):
            problems.append('step %d asks for the ratio with no prompt' % index)
        if kind == 'drop' and 'data-tm-%s' % step.get('from') not in question['statement']:
            problems.append('step %d drops data-tm-%s, which the statement does not have'
                            % (index, step.get('from')))
    if board_at is None:
        problems.append('no step makes the board')
    phases = [step.get('phase') for step in script]
    if any(phases):
        reached = 0
        for index, phase in enumerate(phases):
            if phase not in PHASES:
                problems.append('step %d has phase %r (every step needs one of %s once any has)'
                                % (index, phase, ', '.join(PHASES)))
                continue
            if PHASES.index(phase) < reached and PHASES[reached] != 'check':
                problems.append('step %d (%s) goes back to %s after %s'
                                % (index, script[index].get('kind'), phase, PHASES[reached]))
            # After a check (a carry or a say) the next board starts a new round.
            reached = PHASES.index(phase) if PHASES[reached] == 'check' else max(reached, PHASES.index(phase))
    board = question['board']
    kind = board.get('kind')
    if kind not in BOARD_KINDS:
        problems.append('the board needs kind %s' % ' or '.join(BOARD_KINDS))
    elif kind == 'algebra' and not board.get('equation'):
        problems.append('an algebra board needs an equation')
    elif kind == 'number' and not isinstance(board.get('tiles'), list):
        problems.append('a number board needs a tiles list')
    if problems:
        raise BadQuestion('%s: %s' % (question['id'], '; '.join(problems)))
    return question
