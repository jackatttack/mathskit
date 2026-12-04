"""Smoke: every level of every question set makes sound questions that land on a board.

Role: check · Part of: touchmaths/sets

    RUN projects/touchmaths/tests/smoke_sets.py
    PATHS: projects/touchmaths,projects/algebrakit

For each set and level over many seeds: sets.make (which checks the
question against contracts.py), then algebrakit reads its board. Every
question runs in phases, asks at least one teaching question, and closes
on a solve, then a check that puts the answer back (checks.py raises if it
does not hold) whenever there is a number to put back. Prints a line per
level with one example's script. This is the check a new set must pass.
Playing the boards to their answers: tests/play_boards.js (node).
"""
import random
import sys

from touchmaths import page, sets

ROUNDS = 50
NO_ASKS = ('equations', 'subject', 'quadratics')   # sets with no teaching question (2026-12-04: tapping the next move annoyed)


def main():
    failures, total = [], 0
    for set_id, title, levels in sets.choices():
        for level, label in levels:
            example = None
            for seed in range(ROUNDS):
                total += 1
                try:
                    question = sets.make(set_id, level, random.Random(seed))
                    assert page.board_shape(question), 'algebrakit cannot read %s' % question['board']['equation']
                    script = question['script']
                    assert all(step.get('phase') for step in script), 'a step has no phase'
                    assert set_id in NO_ASKS or any(step['kind'] == 'ask' for step in script), 'no teaching question'
                    kinds = [step['kind'] for step in script]
                    has_number = question['answer'] is not None and not question['board'].get('subject')
                    assert kinds[-1] == ('check' if has_number else 'solve'), 'must end on %s' % (
                        'a check' if has_number else 'a solve')
                    example = example or question
                except Exception as error:  # collect every failure, then report
                    failures.append('%s level %s seed %d: %s' % (set_id, level, seed, error))
            steps = ' > '.join(step['kind'] + ('(%s)' % step['side'] if 'side' in step else '')
                               for step in example['script']) if example else '-'
            print('%-10s %d %-28s %s' % (set_id, level, label, steps))
    print('checked %d questions, %d failed' % (total, len(failures)))
    for line in failures[:12]:
        print('FAIL', line)
    if failures:
        sys.exit(1)


if __name__ == '__main__':
    main()
