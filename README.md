# Maths (mathskit)

Maths lessons to teach from on a shared screen, inside Toolbox for
Pythonista. Each topic is a ladder of stages: the idea, a worked example you
step through, questions with the answer hidden until you reveal it, and the
topic's key facts.

Algebra questions open as touch boards: drag a term across the equals sign,
drag a number into a bracket to expand it, drag what multiplies the letter
across to divide. Only valid moves exist, and any valid route works, so a
student can find their own way to the answer. Formulas can be rearranged to
make any letter the subject.

A question bank draws on the MathsGen question engine for anything a lesson
does not cover yet.

Touch maths plays a question onto a board a step at a time: the shape is
drawn, the facts are named, the pieces gather into an equation, and then you
solve it by touch. Perimeters, angles, parallel lines, polygons,
Pythagoras, trigonometry and formulas. On an iPad (or a phone turned
sideways) the question sits on the left and the board on the right.

## Install

Make a new script in Pythonista (in Documents, not in iCloud), paste this
in and run it:

```python
import urllib.request
URL = 'https://raw.githubusercontent.com/jackatttack/mathskit/main/install.py'
code = urllib.request.urlopen(URL, timeout=60).read().decode('utf-8')
exec(compile(code, 'install.py', 'exec'), {'__name__': '__main__', '__file__': __file__})
```

Maths runs inside Toolbox
([github.com/jackatttack/editorkit](https://github.com/jackatttack/editorkit)),
so the installer installs Toolbox first, or updates it if you have it. Then
it installs into `Documents/Mathskit` and adds Maths and Touch maths cards
to Toolbox. Run the same script again any time to update both: the previous
install is kept as a dated backup.

## What is inside

- `maths_tool.py`: the Maths window (Lessons, Lesson, Facts, Bank). Run it by
  hand, or open Maths from Toolbox.
- `mathskit/`: lessons, worked steps, graphs, flashcards and the pages.
- `touchmaths_tool.py`: the Touch maths window (Lesson, and Choose to pick
  which question sets and levels it draws from).
- `touchmaths/`: the question sets, and the stage that plays them onto a board.
- `algebrakit/`: the touch algebra boards. The move engine is JavaScript
  (`algebrakit/web/engine.js`) and runs in the page.
- `mathsgen/`: the MathsGen question engine the bank draws from.
- `katex/`: KaTeX for the maths, under its MIT licence (`katex/LICENSE`).
- `tests/`: smoke tests. `tests/engine_test.js` runs under node.

## Licence

MIT, see `LICENSE`. KaTeX is MIT licensed by Khan Academy and other
contributors.
