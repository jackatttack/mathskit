"""Finds the kits touchmaths builds on: algebrakit, and wasmkit for copies.

Role: gather · Part of: touchmaths

    equations, board_page = kits.algebrakit()
    typst = kits.typst()             # wasmkit's Typst, for Copy (snapshot.py)

algebrakit is a sibling project (projects/algebrakit) while developing; an
installed copy wins when one imports. Raises MissingKit naming where it
looked. Kits never import touchmaths.
"""
import os
import sys

# projects/touchmaths/touchmaths/kits.py -> projects/algebrakit
SIBLING_ALGEBRAKIT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__)))), 'algebrakit')
SIBLING_NUMBERKIT = os.path.join(os.path.dirname(SIBLING_ALGEBRAKIT), 'numberkit')
SIBLING_WASMKIT = os.path.join(os.path.dirname(SIBLING_ALGEBRAKIT), 'wasmkit')
# Where the iPad Kit puts it on the iPad (touchmaths itself lives in Mathskit there).
HOME_WASMKIT = os.path.expanduser('~/Documents/projects/wasmkit')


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


def numberkit():
    """numberkit's page module, or None if not installed beside touchmaths."""
    try:
        from numberkit import page
        return page
    except ImportError:
        pass
    if os.path.isdir(SIBLING_NUMBERKIT) and SIBLING_NUMBERKIT not in sys.path:
        sys.path.append(SIBLING_NUMBERKIT)
    try:
        from numberkit import page
        return page
    except ImportError:
        return None


def typst():
    """wasmkit's Typst module: an installed wasmkit first, then the sibling
    project, then Documents/projects/wasmkit (where the iPad Kit puts it).
    Only Copy needs it, so it is found when asked for."""
    try:
        from wasmkit import typst as found
        return found
    except ImportError:
        pass
    for folder in (SIBLING_WASMKIT, HOME_WASMKIT):
        if os.path.isdir(folder) and folder not in sys.path:
            sys.path.append(folder)
    try:
        from wasmkit import typst as found
    except ImportError as error:
        raise MissingKit('Copy needs wasmkit (its Typst engine): it does not import and is not at %s or %s (%s)'
                         % (SIBLING_WASMKIT, HOME_WASMKIT, error))
    return found
