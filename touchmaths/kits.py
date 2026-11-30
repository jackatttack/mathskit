"""Finds the kits touchmaths builds on: algebrakit for now.

Role: gather · Part of: touchmaths

    equations, board_page = kits.algebrakit()

algebrakit is a sibling project (projects/algebrakit) while developing; an
installed copy wins when one imports. Raises MissingKit naming where it
looked. Kits never import touchmaths.
"""
import os
import sys

# projects/touchmaths/touchmaths/kits.py -> projects/algebrakit
SIBLING_ALGEBRAKIT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__)))), 'algebrakit')


class MissingKit(RuntimeError):
    """A kit touchmaths needs could not be imported."""


def algebrakit():
    try:
        from algebrakit import equations, page
        return equations, page
    except ImportError:
        pass
    if os.path.isdir(SIBLING_ALGEBRAKIT) and SIBLING_ALGEBRAKIT not in sys.path:
        sys.path.append(SIBLING_ALGEBRAKIT)
    try:
        from algebrakit import equations, page
    except ImportError as error:
        raise MissingKit('touchmaths needs algebrakit: it does not import and is not at %s (%s)'
                         % (SIBLING_ALGEBRAKIT, error))
    return equations, page
