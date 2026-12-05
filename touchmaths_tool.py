"""touchmaths lab: questions from the sets play onto an algebrakit board. Run by hand.

Role: run, check · Part of: touchmaths · Entry

Two tabs. Choose: every set (touchmaths/sets.py) with its levels as
toggles; pick any mix, All or None per set, Clear for a fresh pool. Hold a
level (2026-12-04) to play one question of it now: the Lesson page
opens on it, Same again gives another like it, and New goes back to the
pool. Toggles flip on the page
(web/choose.js) and report back with a message, so the page never redraws
or jumps. The choice is kept between runs (.lab_choice.json beside this
file). Tap a set's name to fold
its levels away (kept in .lab_folds.json); a folded set says how many of
its levels are on. Lesson: the question, New
question, Same again, Replay and Copy, and a line saying where questions
are drawn from. Copy puts the question (statement and figure, colour coded,
cropped to fit) on the clipboard as a picture, for GoodNotes: the page
reports where its labels sit (TouchStage.snapshot), touchmaths/snapshot.py
writes it as Typst and touchmaths/clipboard.py makes the PNG. New draws at random from the levels chosen; Same again draws
a fresh question of the set and level on screen (for testing a change
to one kind). A new set shows in Choose by itself.
"""
import html
import json
import os
import random
import sys
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
ALGEBRAKIT = os.path.join(os.path.dirname(HERE), 'algebrakit')
NUMBERKIT = os.path.join(os.path.dirname(HERE), 'numberkit')
for folder in (HERE, ALGEBRAKIT, NUMBERKIT):
    if os.path.isdir(folder) and folder not in sys.path:
        sys.path.insert(0, folder)
# While touchmaths is young: always load the latest edit of it and its kits.
for name in list(sys.modules):
    if name.split('.')[0] in ('touchmaths', 'algebrakit', 'numberkit'):
        del sys.modules[name]

import editorkit as ek  # noqa: E402
from editorkit.web import cards, prose  # noqa: E402
from editorkit.web import tiles as web_tiles  # noqa: E402

from touchmaths import page as stage_page, sets, snapshot  # noqa: E402

# ---- Settings (editable) --------------------------------------------------
TITLE = 'touchmaths'
EMOJI = '\U0001f4d0'
WINDOW_KEY = 'touchmaths-lab'
CHOICE_FILE = os.path.join(HERE, '.lab_choice_v2.json')   # v2: levels renumbered (2026-12-04)
FIRST_CHOICE = [('perimeter', 1)]     # what Lesson draws from before anything is chosen
FOLD_FILE = os.path.join(HERE, '.lab_folds.json')   # the sets folded away on Choose


# ---- The choice (gather, store) ---------------------------------------------------

def load_choice():
    """[(set id, level)] kept from last time, only those that still exist."""
    known = {(set_id, level) for set_id, _, levels in sets.choices() for level, _ in levels}
    try:
        with open(CHOICE_FILE, encoding='utf-8') as handle:
            kept = [tuple(pair) for pair in json.load(handle)]
    except (OSError, ValueError, TypeError):
        return list(FIRST_CHOICE)
    kept = [pair for pair in kept if pair in known]
    return kept or list(FIRST_CHOICE)


def save_choice(chosen):
    temporary = CHOICE_FILE + '.tmp'
    with open(temporary, 'w', encoding='utf-8') as handle:
        json.dump(sorted(chosen), handle)
    os.replace(temporary, CHOICE_FILE)


def load_folds():
    """The set ids folded away last time (only those that still exist)."""
    try:
        with open(FOLD_FILE, encoding='utf-8') as handle:
            kept = json.load(handle)
    except (OSError, ValueError, TypeError):
        return []
    return [set_id for set_id in kept if set_id in sets.SETS]


def save_folds(folded):
    temporary = FOLD_FILE + '.tmp'
    with open(temporary, 'w', encoding='utf-8') as handle:
        json.dump(sorted(folded), handle)
    os.replace(temporary, FOLD_FILE)


class Lab:
    def __init__(self, window):
        extras = stage_page.page_extras()
        self.lesson = web_tiles.Cards(window, on_pick=self.lesson_picked, zoom_key=WINDOW_KEY,
                                      extra_css=extras)
        self.choose = web_tiles.Cards(window, on_pick=lambda item: None, zoom_key=WINDOW_KEY + '-choose',
                                      extra_css=extras)
        self.choose.on_message('tm-picks', self.picks_sent)
        self.choose.on_message('tm-grab', self.grab_sent)
        self.choose.on_message('tm-folds', self.folds_sent)
        self.folded = load_folds()
        self.window = window
        self.grabbed = False          # the question on screen was held for, not drawn
        self.lesson.on_message('tm-snapshot', self.snapshot_sent)
        self.rng = random.Random()
        self.chosen = load_choice()
        self.question = self.draw()

    # ---- Lesson ------------------------------------------------------------------
    def draw(self):
        set_id, level = self.rng.choice(self.chosen)
        return sets.make(set_id, level, self.rng)

    def lesson_picked(self, item):
        if item == 'copy':
            self.copy()
            return
        if item == 'new':
            self.question = self.draw()
            self.grabbed = False
        elif item == 'again':
            self.question = sets.make(self.question['set'], self.question['level'], self.rng)
        elif item != 'replay':
            return
        self.show_lesson()

    def show_lesson(self):
        page = cards.Page()
        try:
            stage = stage_page.question_html(self.question)
        except Exception as error:  # show the reason on the page, keep the lab open
            stage = '<p style="color:var(--muted)">Could not build this question: %s</p>' % html.escape(repr(error))
        title = sets.SETS[self.question['set']]['title']
        controls = ('<div class="ak-tools tm-controls"><span class="ak-pill" %s>New question</span>'
                    '<span class="ak-pill" %s>Same again</span>'
                    '<span class="ak-pill" %s>Replay</span>'
                    '<span class="ak-pill" %s>Copy</span></div>'
                    '<div class="tm-summary tm-copy-status"></div>'
                    '<div class="tm-summary">%s</div>' % (page.go('new'), page.go('again'), page.go('replay'),
                                                         page.go('copy'), self.summary()))
        # Every draw differs (the tile skips a page it has already shown), so Replay replays.
        self.draws = getattr(self, 'draws', 0) + 1
        controls += '<span hidden data-tm-draw="%d"></span>' % self.draws
        page.prose(prose.heading(title, 1), stage, controls)
        self.lesson.show(page)

    def summary(self):
        """'Angles · level 2: Triangle · from 5 levels chosen'."""
        labels = dict((pair, label) for set_id, _, levels in sets.choices()
                      for pair, label in (((set_id, level), label) for level, label in levels))
        here = (self.question['set'], self.question['level']) 
        pool = '%d level%s chosen' % (len(self.chosen), '' if len(self.chosen) == 1 else 's')
        where = 'picked: New goes back to your %s' % pool if self.grabbed else 'from %s' % pool
        return html.escape('%s · level %d: %s · %s' % (
            sets.SETS[here[0]]['title'], here[1], labels.get(here, ''), where))

    # ---- Copy: the question as a picture on the clipboard ------------------------------
    def copy(self):
        """Ask the page where its figure's labels sit; snapshot_sent does the rest."""
        run = getattr(self.lesson, 'run', None)
        if run is None:
            self.say('Copy needs a newer Toolbox (the page cannot be asked)')
            return
        self.say('Copying\u2026')
        run('window.TouchStage && window.TouchStage.snapshot()')

    def snapshot_sent(self, data):
        question = self.question
        threading.Thread(target=self.make_copy, args=(question, data or {}), daemon=True).start()

    def make_copy(self, question, figure):
        """Off the UI thread: Typst through WebKit's engine, then the PNG."""
        try:
            from touchmaths import clipboard
            width, height = clipboard.copy_typst(snapshot.question_typst(question, figure))
            message = 'Copied \u2713 %d \u00d7 %d px: paste it into GoodNotes' % (width, height)
        except Exception as error:  # say why on the page, keep the lab open
            message = 'Could not copy: %s' % error
        self.say(message)

    def say(self, message):
        from objc_util import on_main_thread
        on_main_thread(lambda: self.lesson.patch('.tm-copy-status', html.escape(message)))()

    # ---- Choose ------------------------------------------------------------------
    def picks_sent(self, data):
        """The Choose page's toggles changed: data is {keys: ['set:level', ...]}."""
        known = {(set_id, level) for set_id, _, levels in sets.choices() for level, _ in levels}
        picked = []
        for key in (data or {}).get('keys', []):
            set_id, _, level = str(key).partition(':')
            pair = (set_id, int(level)) if level.isdigit() else None
            if pair in known and pair not in picked:
                picked.append(pair)
        if not picked:
            return                    # cleared: keep drawing from the last pool until one is on
        self.chosen = picked
        save_choice(self.chosen)
        # The question in play stays unless its level is no longer chosen
        # (a held-for question always stays: New goes to the pool).
        if not self.grabbed and (self.question['set'], self.question['level']) not in self.chosen:
            self.question = self.draw()
            self.show_lesson()
        else:
            self.lesson.patch('.tm-summary', self.summary())

    def folds_sent(self, data):
        """A set was folded or opened on the Choose page: keep which are folded."""
        self.folded = [set_id for set_id in (data or {}).get('sets', []) if set_id in sets.SETS]
        save_folds(self.folded)

    def grab_sent(self, data):
        """A level was held on the Choose page: play one question of it now."""
        set_id, _, level = str((data or {}).get('key', '')).partition(':')
        if set_id not in sets.SETS or not level.isdigit():
            return
        self.question = sets.make(set_id, int(level), self.rng)
        self.grabbed = True
        self.show_lesson()
        from objc_util import on_main_thread
        on_main_thread(lambda: self.window.set_page('Lesson'))()

    def show_choose(self):
        page = cards.Page()
        blocks = [prose.heading('Choose questions', 1),
                  '<p class="tm-summary">Tap a level to add it to the pool; Lesson draws from the pool '
                  'at random. Hold a level to play one of it now. Tap a topic\'s name to fold it away.</p>'
                  '<div class="tm-choose-tools"><span class="tm-summary"><span data-tm-count>%d</span> chosen</span>'
                  '<span class="ak-tool tm-pick-clear" data-tm-pick-all="*" data-tm-value="off">Clear all</span>'
                  '</div>' % len(self.chosen)]
        for section, group in sets.sectioned_choices():
            blocks.append('<div class="tm-section">%s</div>' % html.escape(section))
            for set_id, title, levels in group:
                pills = ''.join('<span class="ak-pill tm-pick%s" data-tm-pick="%s:%d" data-tm-group="%s">'
                                '%d \u00b7 %s</span>' % (' tm-on' if (set_id, level) in self.chosen else '',
                                                         set_id, level, set_id, level, html.escape(label))
                                for level, label in levels)
                on = sum(1 for level, _ in levels if (set_id, level) in self.chosen)
                blocks.append('<div class="tm-set%s"><div class="tm-set-head">'
                              '<span class="tm-fold" data-tm-fold="%s">%s'
                              '<span class="tm-set-count" data-tm-set-count="%s">%s</span></span>'
                              '<span class="tm-set-tools">'
                              '<span class="ak-tool tm-pick" data-tm-pick-all="%s" data-tm-value="on">All</span>'
                              '<span class="ak-tool tm-pick" data-tm-pick-all="%s" data-tm-value="off">None</span>'
                              '</span></div><div class="ak-tools tm-set-levels">%s</div></div>' % (
                                  ' tm-folded' if set_id in self.folded else '', set_id, html.escape(title), set_id,
                                  '%d on' % on if on else '', set_id, set_id, pills))
        page.prose(*blocks)
        self.choose.show(page)


def main():
    window = ek.Window(TITLE, emoji=EMOJI, key=WINDOW_KEY)
    lab = Lab(window)
    lab.show_lesson()
    lab.show_choose()
    window.add_page('Lesson', lab.lesson)
    window.add_page('Choose', lab.choose)
    window.show()
    return window


if __name__ == '__main__':
    ek.run_tool(main)
