"""Every question in the same phases: set up, substitute, solve, check.

Role: contracts · Part of: touchmaths/questions · Pure

    shape(question) -> the question with every step in a phase, a solve
                       step closing its last board, and a check after it

docs/DESIGN_2026-12-03.txt, part 1: one contract for every question type,
with the same phases, so the stage can show where the student is (Set up,
Substitute, Solve, Check between Back and Forward) and every question ends
by putting the answer back in (checks.py).

A generator may give a step its phase; any step without one takes its
kind's phase here (PHASE_OF). A drop or board step is substitute when chips
follow it (numbers go in), else solve. A question with two boards runs the
phases twice: carry and say close the first round (contracts.py checks
the order within each round). The last board gets a solve step unless one
already follows it (sequences say the rule after theirs).
"""
from . import checks

# ---- Rules (do not tune) ---------------------------------------------------
PHASE_OF = {
    'question': 'setup', 'figure': 'setup', 'imply': 'setup', 'gather': 'setup', 'name': 'setup',
    'ratio': 'setup', 'trace': 'setup', 'split': 'setup', 'copy': 'setup', 'hops': 'setup',
    'ask': 'setup', 'chips': 'substitute', 'solve': 'solve', 'carry': 'check', 'say': 'check',
    'check': 'check',
}
MAKES_BOARD = ('drop', 'board')


def shape(question):
    script = [dict(step) for step in question['script']]
    for index, step in enumerate(script):
        if step.get('phase'):
            continue
        if step['kind'] in MAKES_BOARD:
            chips_next = index + 1 < len(script) and script[index + 1]['kind'] == 'chips'
            step['phase'] = 'substitute' if chips_next else 'solve'
        else:
            step['phase'] = PHASE_OF.get(step['kind'], 'setup')
    last_board = max(index for index, step in enumerate(script) if step['kind'] in MAKES_BOARD)
    if not any(step['kind'] == 'solve' for step in script[last_board:]):
        answer = question.get('answer')
        script.append({'kind': 'solve', 'phase': 'solve', 'answer': '' if answer is None else str(answer)})
    caption = checks.caption(question)
    if caption:
        script.append({'kind': 'check', 'phase': 'check', 'caption': caption})
    return dict(question, script=script)
