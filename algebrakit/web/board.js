/* algebrakit board: draws an equation with KaTeX and lets fingers move it.

A board is any element with data-ak-board holding the starting equation
as JSON ({left: [{n, d, v}], right: [...]}). A MutationObserver finds new
boards, so Python only sends HTML and never calls into the page.

Touch grammar (waves 1 and 2):
    tap a term              select it; its valid moves show as pills
    drag a term across =    move it to the other side (sign changes)
    drag towards a like     collect them: it snaps once you are about a
      term                  third of the way there (likeAhead)
    drag a lone 3x under    divide both sides by 3: a dashed bar shows
      the other side        under the other side while 3x is alone
    drag the number in      the same divide, grabbing just the number
      front of a letter
    tap a fraction          simplify it, showing the working: 27/9 becomes
                            (9 x 3)/(9 x 1), the 9s are struck out, then 3
    tap =                   swap the sides
    tap while working shows skip to the result (simplifying, 7\u00b2 = 49,
                            expanding, a number going in)
    drag a bracket's 3      expand: 3(x + 4) shows 3 x x + 3 x 4, then
      into the bracket      3x + 12
    drag a bracket's 3      divide both sides by 3 (when the bracket is
      across =              alone on its side)
    drag a term onto an     factorise the side: 6x + 15 becomes 3(2x + 5)
      unlike term beside it
    drag a bracket by its   move the whole bracket to the other side
      parentheses
    drag the 4 of           into the bracket it lands on:
      4(x - 1)(x + 3)       (4x - 4)(x + 3)
    drag a term onto an     factorise every term from the left up to the
      unlike term           further of the two (factoriseReach)
    drag one bracket of a   each of its terms multiplies the other:
      pair onto the other   (x + 2)(x + 3) -> x(x + 3) + 2(x + 3)
    tap a pair, expand      all four products at once: x x x + x x 3 + ...
    tap a held number's     work out that power alone: 3\u00b2 \u00d7 5 -> 9 \u00d7 5
      power (3\u00b2)          (a tap on the term or a \u00d7 does the power first)
    drag (or tap) a minus   take it out as a -1 piece: -2x -> (-1) \u00d7 2x
    tap a square root       square both sides, once the root is alone
      (nothing in front)    (subject inside a root)
    Factorise (a pill on    quadratic = 0: the factor pairs of the end
      x\u00b2 + 5x + 6 = 0)       number as chips; drag (or tap) one into the
                            brackets to try it: a miss shows what it expands
                            to; a match is the line. Then Each bracket = 0
                            splits into two small boards, solved apart.
    drag the 5 of           into the bracket: (5 x x + 5 x 6)/7; across =:
      5(x + 6)/7            divide both sides by 5 (the 7 is its own piece too)
    drag a square root      the \u221a comes off: let go away from it (or
      alone on its side     across =) and both sides square, as pulling the
                            2 off c\u00b2 roots them
    drag a fraction's 10    across =: multiply both sides, the other side
      (540/10)              in a bracket: 540 = 10(3x + 4)

The target lights while a piece is held over it: green where like terms
are collected (adding), purple where pieces multiply or divide together
(multiplying held numbers, expanding, factorising).

Carrying: a term being dragged sucks up every like term it passes close
to (same side, or the same bracket): each fades, flies into the piece in
the finger and the piece grows (x, 2x, 3x). Letting go makes them all one
collect on the tape. The line itself is not redrawn mid-drag (a removed
element stops the touch reaching the page), so only the piece in the
finger changes until it is let go.

The working (the tape above the line) can be hidden and shown with its
tool. Tapping a line of it takes the board back to that step, the pieces
flying back to where they were; the steps after it stay below the line,
dimmed, and tapping one goes forward to it. Undo steps back the same way.
A new move from an earlier step drops the dimmed ones.

An expression board (no =) has a goal, expand or factorise, and says so
when it is reached.

The page owns these touches: touchend calls preventDefault so the shell's
fast tap stands aside. Animation is CSS transitions started from here,
never a Python frame loop.
*/
(function () {
  'use strict';

  // --- Feel (editable) --------------------------------------------------------
  var DRAG_START = 8;           // px a finger moves before a touch becomes a drag
  var FLY_MS = 380;             // pieces flying to their new places
  var SNAP_BACK_MS = 260;       // a refused drop returning home
  var NOTE_MS = 2600;           // how long a refusal reason stays up
  var NEAR_TERM = 34;           // px: a drop this close to a term counts as onto it
  var SNAP_PROGRESS = 0.3;      // collect once the finger is this share of the way to a like term
  var SNAP_DRIFT = 70;          // ...and no further than this (px) off the line towards it
  var UNDER_ZONE = 0.55;        // a drop this far below the line (in line heights) divides
  var CANCEL_STEP_MS = 1100;    // each step of a simplification: factor, then strike out
  var LEFT_MS = 700;            // ...what is left (3/1) shown before it merges
  var MERGE_MS = 650;           // ...the 1 and the line fading as the top comes down (board.css .ak-merging)
  var EXPAND_STEP_MS = 1100;    // how long 3 x x + 3 x 4 shows before 3x + 12
  var SMALLEST = 0.55;          // a long line shrinks to fit, but no smaller than this
  var HOME_MARGIN = 6;          // px round a piece's own spot: let go there and nothing happens
  var CARRY_REACH = 8;          // px: the finger must pass over a like term (this close to it) to suck it up
  var CARRY_START = 30;         // px the finger travels from where it picked up before carrying can start
  var POWER_CORNER = 0.45;      // a touch in this share of a square's top right grabs its power
  var POWER_RISE = 0.6;         // a square dragged up this steeply (rise over run) pulls its power
  var POWER_PULL = 26;          // px the power must travel off its term before letting go roots
  var BOTTOM_ZONE = 0.55;       // a touch below this share of a fraction's height grabs its bottom
  var BOTTOM_FALL = 0.6;        // a fraction dragged down this steeply (fall over run) pulls its bottom
  var DEBUG_TOUCH = false;      // true: a red dot where the board measures the finger, and its offset
  var THROUGH_START_MS = 250;   // multiplying through: a pause before the multiplier sets off
  var THROUGH_STEP_MS = 650;    // ...then it flies into each term in turn, this long apart
  var THROUGH_FLY_MS = 600;     // ...each flight this long
  var THROUGH_DIM = 0.35;       // terms still waiting for it, this faint
  // Moves that light their target green (adding like terms); every other
  // move that lights one (multiply, expand, absorb, split, factorise) is
  // multiplying or dividing pieces together and lights purple
  // (board.css .ak-target-times). 2026-12-04: the colour says which rule.
  var ADDING_MOVES = ['collect'];

  // Colours for families of like terms (editable). x and x squared keep
  // theirs everywhere; any other family (a, m, y\u00b2...) takes the next
  // colour in order of first appearance on the board, like mathskit's
  // colouring of like terms. Numbers and brackets are coloured by CSS.
  var FAMILY_FIXED = {x1: 'var(--ak-letter)', x2: 'var(--ak-square)'};
  var FAMILY_PALETTE = ['#3fb950', '#f778ba', '#a5d6ff', '#e3b341', '#ff7b72'];

  var E = window.AlgebraEngine;

  // Draw TeX into the live line, shrinking it to fit the board's width
  // (the working for (x + 2)(x + 3) is four products long).
  function render(el, tex) {
    window.katex.render(tex, el, {displayMode: true, trust: true, strict: false,
                                  throwOnError: false});
    fit(el);
  }

  // Shrink the drawn line to the room it has now, from its full size. Run
  // again when the room changes (a host's focus view, a resize): a line
  // shrunk for a narrow column otherwise stays small on a wide board.
  function fit(el) {
    var maths = el.querySelector('.katex');
    if (!maths) { return; }
    maths.style.fontSize = '';
    var room = el.clientWidth - 8, wanted = maths.scrollWidth;
    if (wanted > room && room > 0) {
      var size = parseFloat(window.getComputedStyle(maths).fontSize);
      maths.style.fontSize = (size * Math.max(SMALLEST, room / wanted)) + 'px';
    }
  }

  // --- Page zoom ---------------------------------------------------------------
  //
  // editorkit's pinch zoom is CSS zoom on the page (pinch='reflow'). Three
  // measures then differ: a touch's clientX/Y (screen points), the rects
  // getBoundingClientRect gives (this old WebKit may or may not apply the
  // zoom to them), and the CSS pixels that style.left and translate are
  // written in (drawn zoomed). measure() reads both ratios from the page
  // rather than assuming either; at zoom 1 both are 1 and nothing changes.
  //   zoom   screen points per CSS pixel (CSS zoom multiplied up the tree)
  //   rect   rect units per CSS pixel (a rect's width over offsetWidth)
  // 2026-11-21: zoomed in, the lifted piece ran ahead of the finger.

  function pageZoom(el) {
    var zoom = 1;
    for (var node = el; node && node.nodeType === 1; node = node.parentNode) {
      var value = parseFloat(window.getComputedStyle(node).zoom);
      if (value > 0) { zoom *= value; }
    }
    return zoom;
  }

  function measure(el) {
    var width = el.offsetWidth;
    var rect = width ? el.getBoundingClientRect().width / width : 1;
    return {zoom: pageZoom(el) || 1, rect: rect || 1};
  }

  // Where each [data-attr] piece sits inside root, in CSS pixels (ready for
  // style.left and translate inside root).
  function rectsOf(root, attr) {
    var out = {};
    var base = root.getBoundingClientRect();
    var scale = measure(root).rect;
    var els = root.querySelectorAll('[data-' + attr + ']');
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      out[els[i].getAttribute('data-' + attr)] = {
        left: (r.left - base.left) / scale, top: (r.top - base.top) / scale,
        width: r.width / scale, height: r.height / scale,
        html: els[i].outerHTML
      };
    }
    return out;
  }

  function Board(el, shape) {
    this.el = el;
    // Colours for letters one by one, when the host sends them (touchmaths
    // formula questions): each letter keeps its question colour here.
    this.letterColours = shape.colours || null;
    // The question's own letter (touchmaths picks any: n, p, t...) takes
    // x's colours, so it matches the figure.
    this.lead = shape.lead || 'x';
    if (this.letterColours) { el.classList.add('ak-lettered'); }
    // A small board of a split (x + 2 = 0) starts from a made equation and
    // tells only its parent when it is solved.
    this.child = !!shape.child;
    this.start = shape.eq ? E.copy(shape.eq) : E.make(shape);
    this.restart();
    this.build();
    this.draw(null);
  }

  // Fit the live line to the board's width again (the host calls this
  // when the board's room changes; a window resize does it by itself).
  Board.prototype.refit = function () {
    if (this.live && document.body.contains(this.el)) { fit(this.live); }
  };

  // Draw TeX into the live line and colour each family of like terms.
  Board.prototype.show = function (tex) {
    render(this.live, tex);
    this.paint(this.live);
  };

  Board.prototype.paint = function (root) {
    // Letter colours from the host: paint each letter (and a number going
    // in for it, which carries its letter while the working shows); terms
    // stay uncoloured and numbers keep the number colour.
    if (this.letterColours) {
      var tagged = root.querySelectorAll('[data-v]');
      for (var j = 0; j < tagged.length; j++) {
        var own = this.letterColours[tagged[j].getAttribute('data-v')];
        if (own) { tagged[j].style.color = own; }
      }
      return;
    }
    var colours = this.colours || (this.colours = {});
    var used = Object.keys(colours).length;
    var els = root.querySelectorAll('[data-f]');
    for (var i = 0; i < els.length; i++) {
      var family = els[i].getAttribute('data-f');
      if (family === 'n' || family === 'g') { continue; }
      if (!colours[family]) {
        colours[family] = FAMILY_FIXED[family] || this.leadColour(family) ||
                          FAMILY_PALETTE[used++ % FAMILY_PALETTE.length];
      }
      els[i].style.color = colours[family];
    }
  };

  // The lead letter's families take x's fixed colours (n1 as x1, n2 as x2).
  Board.prototype.leadColour = function (family) {
    if (this.lead === 'x') { return null; }
    var power = family.slice(this.lead.length);
    return family.indexOf(this.lead) === 0 && /^\d+$/.test(power) ? FAMILY_FIXED['x' + power] || null : null;
  };

  // --- Surviving a rebuilt web view -------------------------------------------
  //
  // editorkit swaps in a fresh web view when a window grows (it draws right
  // where a resized old one clips). The page is loaded again, so a board
  // would start over. A board therefore registers in window.ekKeepers: the
  // tile asks the old page for keep() before the swap and hands the result
  // to restore() on the new page, so the working survives a resize.

  Board.prototype.keep = function () {
    if (!document.body.contains(this.el)) { return null; }   // replaced: nothing to keep
    return {eq: this.eq, history: this.history, ahead: this.ahead, colours: this.colours || {},
            tapeHidden: !!this.tapeHidden,
            children: this.children ? this.children.map(function (child) { return child.keep(); }) : null};
  };

  Board.prototype.restore = function (kept) {
    if (!kept || !kept.eq) { return; }
    this.eq = kept.eq;
    this.history = kept.history || [];
    this.ahead = kept.ahead || [];
    this.colours = kept.colours || {};
    this.selected = null;
    this.showTape(!kept.tapeHidden);
    this.draw(null);
    if (kept.children && this.children) {
      var children = this.children;
      kept.children.forEach(function (one, i) { if (one && children[i]) { children[i].restore(one); } });
      this.checkOr();
    }
  };

  Board.prototype.restart = function () {
    this.eq = E.copy(this.start);
    this.history = [];          // [{eq, label}] the lines before this one
    this.ahead = [];            // [{label, eq}] steps after this one, after going back
    this.selected = null;
  };

  // --- The page parts ---------------------------------------------------------

  Board.prototype.build = function () {
    this.el.innerHTML =
      '<div class="ak-trail"></div>' +
      '<div class="ak-stage"><div class="ak-live"></div><div class="ak-ghosts"></div></div>' +
      '<div class="ak-quad"></div><div class="ak-or"></div>' +
      '<div class="ak-ahead"></div>' +
      '<div class="ak-note"></div>' +
      '<div class="ak-pills"></div>' +
      '<div class="ak-tools">' +
      '<span class="ak-tool" data-ak-tool="undo">Undo</span>' +
      '<span class="ak-tool" data-ak-tool="restart">Restart</span>' +
      '<span class="ak-tool" data-ak-tool="tape">Hide working</span></div>';
    this.trail = this.el.querySelector('.ak-trail');
    this.aheadBox = this.el.querySelector('.ak-ahead');
    this.tapeTool = this.el.querySelector('[data-ak-tool="tape"]');
    this.stage = this.el.querySelector('.ak-stage');
    this.live = this.el.querySelector('.ak-live');
    this.ghosts = this.el.querySelector('.ak-ghosts');
    this.note = this.el.querySelector('.ak-note');
    this.pills = this.el.querySelector('.ak-pills');
    this.quadBox = this.el.querySelector('.ak-quad');
    this.orBox = this.el.querySelector('.ak-or');
    this.listen();
  };

  Board.prototype.draw = function (result, overrides) {
    var before = result ? rectsOf(this.stage, 't') : null;
    var factorsBefore = result ? rectsOf(this.stage, 'k') : null;
    var frontsBefore = result ? rectsOf(this.stage, 'kf') : null;
    this.show(E.tex(this.eq, overrides));
    this.drawQuad();
    this.drawOr();
    this.drawTrail();
    this.drawPills();
    this.markSelected();
    var answer = E.solved(this.eq);
    var finished = E.finished(this.eq);
    this.el.classList.toggle('ak-solved', !!(answer || finished));
    if (finished) { this.say(finished, true); }
    if (answer && !answer.flipped) {
      this.say('Solved: ' + answer.letter + ' = ' + answer.value.replace('-', '\u2212'), true);
      this.sayAnswer(answer);
      // Tell the page (a touchmaths stage waits on this to go on).
      if (window.CustomEvent) {
        this.el.dispatchEvent(new CustomEvent('ak-solved', {bubbles: !this.child,
          detail: {letter: answer.letter, value: answer.value}}));
      }
    } else if (answer) {
      this.say('Tap = to swap the sides and finish.', true);
    }
    if (result) { this.animate(before, result.effects || {}, factorsBefore, frontsBefore); }
  };

  // The solved message drawn as maths (KaTeX), coloured like the board:
  // t = (v - u)/a reads as a fraction, not slashes. The plain words stay
  // as the fallback when the answer has no TeX.
  Board.prototype.sayAnswer = function (answer) {
    if (!answer.tex || !window.katex) { return; }
    var holder = document.createElement('span');
    try {
      window.katex.render('\\text{Solved: }' + answer.tex, holder,
                          {throwOnError: false, trust: true, strict: false});
    } catch (error) {
      return;
    }
    this.paint(holder);
    this.note.innerHTML = '';
    this.note.appendChild(holder);
  };

  // The tape: each earlier line with the move that followed it (tap one to
  // go back to it), and below the live line the steps after this one when
  // the board has gone back (dimmed; tap one to go forward to it).
  Board.prototype.drawTrail = function () {
    var html = '';
    for (var i = 0; i < this.history.length; i++) {
      // Only the small pill goes back (the line itself is easy to hit by accident).
      html += '<div class="ak-line"><span class="ak-line-tex" data-ak-line="' + i + '"></span>' +
              '<span class="ak-line-op">' + this.history[i].label + '</span>' +
              '<span class="ak-line-go" data-ak-step="' + i + '">\u21ba</span></div>';
    }
    this.trail.innerHTML = html;
    var spans = this.trail.querySelectorAll('[data-ak-line]');
    for (var j = 0; j < spans.length; j++) {
      window.katex.render(E.plainTex(this.history[j].eq), spans[j],
                          {displayMode: false, trust: true, strict: false, throwOnError: false});
    }
    var later = '';
    for (var a = 0; a < this.ahead.length; a++) {
      later += '<div class="ak-line ak-line-ahead">' +
               '<span class="ak-line-op">' + this.ahead[a].label + '</span>' +
               '<span class="ak-line-tex" data-ak-ahead="' + a + '"></span>' +
               '<span class="ak-line-go" data-ak-forward="' + a + '">\u21bb</span></div>';
    }
    this.aheadBox.innerHTML = later;
    var next = this.aheadBox.querySelectorAll('[data-ak-ahead]');
    for (var b = 0; b < next.length; b++) {
      window.katex.render(E.plainTex(this.ahead[b].eq), next[b],
                          {displayMode: false, trust: true, strict: false, throwOnError: false});
    }
  };

  // Hide or show the tape (the working above and the steps below).
  Board.prototype.showTape = function (on) {
    this.tapeHidden = !on;
    this.el.classList.toggle('ak-tape-hidden', !on);
    if (this.tapeTool) { this.tapeTool.textContent = on ? 'Hide working' : 'Show working'; }
  };

  // Go back to line index of the tape: the steps from there on wait, dimmed,
  // to be gone forward to. Pieces fly back (they keep their ids).
  Board.prototype.backTo = function (index) {
    if (this.busy || index < 0 || index >= this.history.length) { return; }
    var steps = this.history.slice(index);
    var waiting = [];
    for (var i = 0; i < steps.length; i++) {
      waiting.push({label: steps[i].label, eq: i + 1 < steps.length ? steps[i + 1].eq : this.eq});
    }
    this.ahead = waiting.concat(this.ahead);
    this.eq = this.history[index].eq;
    this.history = this.history.slice(0, index);
    this.selected = null;
    this.hush();
    this.draw({effects: {}});
  };

  // Go forward to dimmed step index, replaying the steps up to it.
  Board.prototype.forwardTo = function (index) {
    if (this.busy || index < 0 || index >= this.ahead.length) { return; }
    for (var i = 0; i <= index; i++) {
      this.history.push({eq: this.eq, label: this.ahead[0].label});
      this.eq = this.ahead.shift().eq;
    }
    this.selected = null;
    this.hush();
    this.draw({effects: {}});
  };

  Board.prototype.drawPills = function () {
    var html = '';
    if (this.selected !== null) {
      var moves = E.available(this.eq, this.selected);
      this.moves = moves;
      for (var i = 0; i < moves.length; i++) {
        html += '<span class="ak-pill" data-ak-move="' + i + '">' + moves[i].label + '</span>';
      }
    }
    this.pills.innerHTML = html;
  };

  Board.prototype.markSelected = function () {
    var els = this.live.querySelectorAll('[data-t]');
    for (var i = 0; i < els.length; i++) {
      els[i].classList.toggle('ak-picked', +els[i].getAttribute('data-t') === this.selected);
    }
  };

  Board.prototype.say = function (text, stay) {
    var note = this.note;
    note.textContent = text;
    note.classList.add('ak-note-on');
    clearTimeout(this.noteTimer);
    if (!stay) {
      this.noteTimer = setTimeout(function () { note.classList.remove('ak-note-on'); }, NOTE_MS);
    }
  };

  Board.prototype.hush = function () {
    clearTimeout(this.noteTimer);
    this.note.classList.remove('ak-note-on');
  };

  // --- Moves ------------------------------------------------------------------

  Board.prototype.play = function (move) {
    if (this.busy) { return false; }
    if (move.kind === 'simplify' && !move.shown) { return this.simplifySlowly(move); }
    // Moves with working to show (3 x x + 3 x 4; a number going in: 2 x 5).
    if (move.kind === 'expand' || move.kind === 'absorb' || move.kind === 'substitute' ||
        move.kind === 'root') {
      return this.expandSlowly(move);
    }
    var result = E.play(this.eq, move);
    if (!result.ok) {
      this.say(result.reason);
      if (move.kind === 'pair' && result.tried) { this.showTry(move, result.tried, false); }
      return false;
    }
    if (result.effects && result.effects.through) { return this.throughSlowly(result); }
    if (move.kind === 'pair') { this.quadOpen = false; this.tried = {}; }
    this.history.push({eq: this.eq, label: result.label});
    this.eq = result.eq;
    this.ahead = [];            // a new move from an earlier step: the old steps after it go
    this.selected = null;
    this.hush();
    this.draw(result);
    if (move.kind === 'pair' && result.effects.tried) {
      this.sayTex(result.label.replace(/\u2212/g, '-') + ' = ' + result.effects.tried.tex + '\\;\\checkmark');
    }
    return true;
  };

  // --- Working that shows for a moment, and skipping it ---------------------
  //
  // While working shows (simplifying, expanding, a number going in) the
  // board is busy and moves wait. Each pause is held here, so a tap on the
  // board skips straight to the result (skip). 2026-12-03: the
  // simplify and 7\u00b2 animations should be skippable.

  Board.prototype.wait = function (ms, fn) {
    var self = this;
    var entry = {fn: fn};
    entry.timer = setTimeout(function () {
      if (self.pending === entry) { self.pending = null; }
      fn();
    }, ms);
    this.pending = entry;
  };

  // Run every waiting pause now (one may start another: run those too).
  Board.prototype.skip = function () {
    for (var guard = 0; this.pending && guard < 10; guard++) {
      var entry = this.pending;
      this.pending = null;
      clearTimeout(entry.timer);
      entry.fn();
    }
  };

  // Simplifying shows its working before the answer: the fraction is
  // written as common factor times what is left, the common factors are
  // struck out, then the simplified number flies into place. Moves wait
  // until it is done; a tap skips to the end.
  Board.prototype.simplifySlowly = function (move) {
    var steps = E.cancelSteps(this.eq, move.args[0]);
    if (!steps) { return this.play({kind: 'simplify', args: move.args, shown: true}); }
    var self = this;
    this.busy = true;
    this.selected = null;
    this.drawPills();
    this.hush();
    function finish() {
      self.live.classList.remove('ak-merging');
      self.busy = false;
      self.play({kind: 'simplify', args: move.args, shown: true});
    }
    this.show(E.tex(this.eq, steps[0]));
    this.wait(CANCEL_STEP_MS, function () {
      self.show(E.tex(self.eq, steps[1]));
      self.wait(CANCEL_STEP_MS, function () {
        if (!steps[2]) { finish(); return; }
        // What is left, on its own (3/1); over 1 it merges into 3.
        self.show(E.tex(self.eq, steps[2]));
        self.wait(LEFT_MS, function () {
          if (!steps.merge) { finish(); return; }
          self.live.getBoundingClientRect();     // start the merge from where it is drawn
          self.live.classList.add('ak-merging');
          self.wait(MERGE_MS, finish);
        });
      });
    });
    return true;
  };

  // Expanding shows its working: the factor flies into each term as
  // 3 x x + 3 x 4, which then settles to 3x + 12.
  Board.prototype.expandSlowly = function (move) {
    var result = E.play(this.eq, move);
    if (!result.ok) { this.say(result.reason); return false; }
    var working = result.working;
    var self = this;
    if (!working) {                 // held results (5 x x): the board itself is the working
      this.history.push({eq: this.eq, label: result.label});
      this.eq = result.eq;
      this.ahead = [];
      this.selected = null;
      this.hush();
      this.draw(result);
      return true;
    }
    this.history.push({eq: this.eq, label: result.label});
    this.eq = result.eq;
    this.ahead = [];
    this.selected = null;
    this.hush();
    this.busy = true;
    this.draw(result, working);
    this.wait(EXPAND_STEP_MS, function () {
      self.busy = false;
      self.draw({effects: {}});
    });
    return true;
  };

  // Multiplying through (a bottom dragged across a crowded side): the board
  // settles, the terms that take the multiplier wait faint, and a copy of
  // the bottom flies into each in turn, which then lights (2026-12-04:
  // slower and more deliberate). A tap skips to the end.
  Board.prototype.throughSlowly = function (result) {
    var through = result.effects.through;
    var bottoms = rectsOf(this.stage, 'u'), factors = rectsOf(this.stage, 'k');
    var from = bottoms[through.from] || factors[through.from] || null;
    var self = this;
    this.history.push({eq: this.eq, label: result.label});
    this.eq = result.eq;
    this.ahead = [];
    this.selected = null;
    this.hush();
    this.busy = true;
    this.draw({effects: {freed: result.effects.freed || []}});
    this.say(result.word, true);
    var after = rectsOf(this.stage, 't');
    var waiting = through.into.map(function (id) { return self.live.querySelector('[data-t="' + id + '"]'); });
    waiting.forEach(function (el) { if (el) { el.style.opacity = String(THROUGH_DIM); } });
    function land(i) {
      if (i >= waiting.length) {
        self.busy = false;
        self.hush();
        return;
      }
      if (from && after[through.into[i]]) { self.ghost(from, after[through.into[i]], THROUGH_FLY_MS); }
      self.wait(THROUGH_STEP_MS, function () {
        var el = waiting[i];
        if (el) { el.style.opacity = ''; el.classList.add('ak-touched'); }
        land(i + 1);
      });
    }
    this.wait(THROUGH_START_MS, function () { land(0); });
    return true;
  };

  // One step back; the step undone waits, dimmed, to be gone forward to.
  Board.prototype.undo = function () {
    if (this.busy || !this.history.length) { return; }
    this.backTo(this.history.length - 1);
  };

  // --- Animation: pieces fly from where they were (FLIP) ----------------------

  Board.prototype.animate = function (before, effects, factorsBefore, frontsBefore) {
    var after = rectsOf(this.stage, 't');
    var self = this;
    var flipped = effects.flipped || [];
    var touched = (effects.scaled || []).concat(effects.simplified || []);
    var els = this.live.querySelectorAll('[data-t]');
    for (var i = 0; i < els.length; i++) {
      var id = els[i].getAttribute('data-t');
      var was = before[id], now = after[id];
      var el = els[i];
      if (was && now) {
        el.style.transition = 'none';
        el.style.transform = 'translate(' + (was.left - now.left) + 'px,' +
                             (was.top - now.top) + 'px)';
      } else {
        el.style.transition = 'none';
        el.style.opacity = '0';
      }
      if (flipped.indexOf(+id) >= 0) { el.classList.add('ak-flip'); }
      if (touched.indexOf(+id) >= 0) { el.classList.add('ak-touched'); }
    }
    // Pieces that left the equation (collected into another) fly as ghosts
    // into the piece that took them, then fade.
    var merged = effects.merged || [];
    for (var m = 0; m < merged.length; m++) {
      var from = before[merged[m][0]];
      var into = after[merged[m][1]] || before[merged[m][1]];
      if (from) { this.ghost(from, into); }
    }
    // A bracket's factor, expanded, flies into every term it multiplies.
    var spread = effects.spread || [];
    for (var p = 0; p < spread.length; p++) {
      // From a bracket's factor (3 in 3(x + 4)) or from a term (the 3 of
      // (x + 3), flying into x times 3 and 2 times 3).
      var factor = (effects.front && (frontsBefore || {})[spread[p][0]]) ||
                   (factorsBefore || {})[spread[p][0]] || before[spread[p][0]];
      if (!factor || !factor.width) { continue; }
      for (var q = 0; q < spread[p][1].length; q++) {
        if (after[spread[p][1][q]]) { this.ghost(factor, after[spread[p][1][q]]); }
      }
    }
    this.live.getBoundingClientRect();      // apply the starting positions now
    for (var k = 0; k < els.length; k++) {
      els[k].style.transition = 'transform ' + FLY_MS + 'ms cubic-bezier(.2,.8,.2,1), ' +
                                'opacity ' + FLY_MS + 'ms ease';
      els[k].style.transform = '';
      els[k].style.opacity = '';
    }
    setTimeout(function () {
      var done = self.live.querySelectorAll('.ak-flip, .ak-touched');
      for (var j = 0; j < done.length; j++) {
        done[j].classList.remove('ak-flip');
        done[j].classList.remove('ak-touched');
      }
    }, FLY_MS + 400);
  };

  Board.prototype.ghost = function (from, into, ms) {
    ms = ms || FLY_MS;
    var g = document.createElement('div');
    g.className = 'ak-ghost katex';
    g.innerHTML = from.html;
    g.style.left = from.left + 'px';
    g.style.top = from.top + 'px';
    this.ghosts.appendChild(g);
    g.getBoundingClientRect();
    g.style.transition = 'transform ' + ms + 'ms cubic-bezier(.2,.8,.2,1), opacity ' +
                         ms + 'ms ease-in';
    if (into) {
      g.style.transform = 'translate(' + (into.left - from.left) + 'px,' +
                          (into.top - from.top) + 'px) scale(0.6)';
    }
    g.style.opacity = '0';
    setTimeout(function () { if (g.parentNode) { g.parentNode.removeChild(g); } }, ms + 50);
  };

  // --- Touch ------------------------------------------------------------------

  function closest(el, attr) {
    while (el && el.getAttribute) {
      if (el.hasAttribute(attr)) { return el; }
      el = el.parentNode;
    }
    return null;
  }

  Board.prototype.listen = function () {
    var self = this;
    // A touch in the small boards of a split is theirs.
    function mine(e) { return !(self.orBox && self.orBox.contains(e.target)); }
    this.el.addEventListener('touchstart', function (e) { if (mine(e)) { self.down(e); } }, {passive: false});
    this.el.addEventListener('touchmove', function (e) { if (mine(e)) { self.moveTo(e); } }, {passive: false});
    this.el.addEventListener('touchend', function (e) { if (mine(e)) { self.up(e); } }, {passive: false});
    this.el.addEventListener('touchcancel', function () { self.cancel(); });
    // Fallback for a click the browser sends (a touch the page did not see).
    this.el.addEventListener('click', function (e) {
      if (!mine(e)) { return; }
      if (Date.now() - (self.lastTouch || 0) < 700) { return; }
      if (self.busy) { self.skip(); return; }
      self.tapAt(e.target);
    });
  };

  // --- Where a finger is, in the page's own measure ---------------------------
  //
  // Drops are judged against getBoundingClientRect. In the old UIWebView a
  // touch's clientX/Y can sit well off those rects (seen after editorkit
  // swaps in a fresh web view: CSS zoom on the page, scrolled back), while
  // two things stay true: WebKit hands the touch to the right element, and
  // the finger's movement (clientX/Y differences) is in the rects' measure
  // (the lifted piece follows the finger). So each touch is anchored where
  // it went down: if clientX/Y lands on the touched element it is used as it
  // is; otherwise the offset from it to the centre of that element (a small
  // KaTeX glyph, so within a few px of the finger) is added to every reading.

  function anchor(touch, target) {
    var r = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
    if (!r || !r.width) { return [0, 0]; }
    var x = touch.clientX, y = touch.clientY, slack = 4;
    if (x >= r.left - slack && x <= r.right + slack && y >= r.top - slack && y <= r.bottom + slack) {
      return [0, 0];
    }
    return [r.left + r.width / 2 - x, r.top + r.height / 2 - y];
  }

  // Where the finger is now, in the rects' measure: the anchored starting
  // point plus the finger's movement, converted from screen points to rect
  // units (t.measure, taken when the touch went down).
  function at(t, touch) {
    var k = t.measure.rect / t.measure.zoom;
    return [t.x + t.offset[0] + (touch.clientX - t.x) * k,
            t.y + t.offset[1] + (touch.clientY - t.y) * k];
  }

  Board.prototype.down = function (e) {
    // A touch while working shows skips to the result, and does nothing else.
    if (this.busy) { e.preventDefault(); this.skip(); this.touch = null; this.lastTouch = Date.now(); return; }
    if (e.touches.length !== 1) { this.cancel(); return; }
    var touch = e.touches[0];
    // What is underneath a term (data-u: the 3 of x/3) drags like its
    // coefficient (data-c) but multiplies instead of dividing.
    // A held number (the 3 of 2 \u00d7 3w, touchmaths substituting) is a
    // piece of its own: onto another number of its term multiplies them,
    // across = divides both sides by it (E.multiply, divide 'held:i').
    // A factor pair chip (quadratics) drags onto the empty brackets.
    var pairChip = closest(e.target, 'data-ak-pair');
    if (pairChip) {
      this.touch = {
        x: touch.clientX, y: touch.clientY, target: e.target, piece: pairChip, kind: 'pair',
        index: +pairChip.getAttribute('data-ak-pair'),
        dragging: false, measure: measure(this.stage), offset: anchor(touch, e.target)
      };
      e.preventDefault();
      return;
    }
    // A minus (data-s, a term outside brackets) is a piece of its own:
    // pulled off its term it comes out as -1 (E.minus).
    var minusSign = closest(e.target, 'data-s');
    if (minusSign) {
      this.touch = {
        x: touch.clientX, y: touch.clientY, target: e.target, piece: minusSign, kind: 'minus',
        id: +minusSign.getAttribute('data-s'),
        dragging: false, measure: measure(this.stage), offset: anchor(touch, e.target)
      };
      e.preventDefault();
      return;
    }
    // A square root alone on its side, ready to be squared, is grabbed as
    // its \u221a from anywhere on it (2026-12-04: pull the root off as a
    // square's 2 is pulled off). Dragged away or across =, both sides square.
    var rootEl = closest(e.target, 'data-b');
    var rootId = rootEl ? +rootEl.getAttribute('data-b') : null;
    if (rootEl && E.play(this.eq, {kind: 'square', args: [rootId]}).ok) {
      this.touch = {
        x: touch.clientX, y: touch.clientY, target: e.target, piece: rootEl, kind: 'rootsign', id: rootId,
        dragging: false, measure: measure(this.stage), offset: anchor(touch, e.target)
      };
      e.preventDefault();
      return;
    }
    // The number in front of a fraction bracket (data-kf, the 5 of
    // 5(x + 6)/7) is a piece of its own: into the bracket, or across =.
    var frontEl = closest(e.target, 'data-kf');
    if (frontEl) {
      this.touch = {
        x: touch.clientX, y: touch.clientY, target: e.target, piece: frontEl, kind: 'front',
        id: +frontEl.getAttribute('data-kf'),
        dragging: false, measure: measure(this.stage), offset: anchor(touch, e.target)
      };
      e.preventDefault();
      return;
    }
    var heldNumber = closest(e.target, 'data-m');
    if (heldNumber) {
      this.touch = {
        x: touch.clientX, y: touch.clientY, target: e.target, piece: heldNumber, kind: 'held',
        id: +heldNumber.getAttribute('data-m'), index: +heldNumber.getAttribute('data-mi'),
        dragging: false, measure: measure(this.stage), offset: anchor(touch, e.target)
      };
      e.preventDefault();
      return;
    }
    var under = closest(e.target, 'data-u');
    var coefficient = under || closest(e.target, 'data-c');
    var factor = closest(e.target, 'data-k');
    var term = closest(e.target, 'data-t');
    if (factor && !factor.getBoundingClientRect().width) { factor = null; }   // (x + 4): no 3
    // Anything inside a bracket lifts the bracket alone (the (x + 1) of
    // a(x + 1)), unless the term touched has a move of its own in there (a
    // like term, or an inside that factorises). The parentheses belong to
    // the whole item, so they still lift a(x + 1) entire.
    var bracket = closest(e.target, 'data-b');
    if (bracket && term && bracket !== term && bracket.contains(term) &&
        !E.insideMoves(this.eq, +term.getAttribute('data-t'))) {
      coefficient = null; under = null; factor = null; term = null;
    } else {
      bracket = null;
    }
    var piece = coefficient || factor || bracket || term;
    var offset = anchor(touch, e.target);
    this.touch = {
      x: touch.clientX, y: touch.clientY, target: e.target, piece: piece,
      kind: coefficient ? 'coefficient' : factor ? 'factor' : bracket ? 'bracket' : term ? 'term' : null,
      part: under ? 'bottom' : 'top',
      id: coefficient ? +coefficient.getAttribute(under ? 'data-u' : 'data-c') :
          factor ? +factor.getAttribute('data-k') :
          bracket ? +bracket.getAttribute('data-b') :
          term ? +term.getAttribute('data-t') : null,
      dragging: false,
      measure: measure(this.stage),
      offset: offset
    };
    if (this.touch.kind === 'term') { this.powerFor(this.touch, touch); this.bottomFor(this.touch, touch); }
    if (this.touch.piece) { e.preventDefault(); }   // hold the page still for a drag
  };

  // --- Pulling a power off (c\u00b2 -> c: square root both sides) ------------
  //
  // The little 2 of c\u00b2 is too small to hit reliably, so a square's power
  // is grabbed three ways: touching the 2 itself, touching the top right of
  // the term (POWER_CORNER of its width and height), or, on a board that
  // can square root, dragging the term up steeply (POWER_RISE): sideways
  // still carries the whole term across =. Letting go once the 2 is
  // POWER_PULL off the term square roots both sides.

  function isSquare(term) {
    if (!term || !E.isTerm(term)) { return false; }
    var names = Object.keys(term.l || {}).filter(function (v) { return term.l[v]; });
    return names.length === 1 && term.l[names[0]] === 2;
  }

  function hasClass(el, name, stop) {
    while (el && el !== stop && el.classList) {
      if (el.classList.contains(name)) { return true; }
      el = el.parentNode;
    }
    return false;
  }

  // Marks the touch t as on a square: t.power is the 2's element, and
  // t.pulling is true when the touch already grabs it (the 2, or the corner).
  Board.prototype.powerFor = function (t, touch) {
    var found = E.find(this.eq, t.id);
    if (!found || found.group || found.product || !isSquare(found.term)) { return; }
    var power = t.piece.querySelector('.msupsub');
    if (!power) { return; }
    t.power = power;
    if (hasClass(t.target, 'msupsub', t.piece)) { t.pulling = true; return; }
    // The corner, only when the finger's reading is on the piece (see anchor).
    if (t.offset[0] || t.offset[1]) { return; }
    var r = t.piece.getBoundingClientRect();
    t.pulling = touch.clientX >= r.right - r.width * POWER_CORNER &&
                touch.clientY <= r.top + r.height * POWER_CORNER;
  };

  // --- Pulling the bottom off a fraction (O/10: the 10) --------------------
  //
  // What is underneath is small too, so it is grabbed by itself, by the
  // lower part of the fraction (below BOTTOM_ZONE of its height), or by
  // dragging the fraction down steeply (BOTTOM_FALL). It then drags as the
  // bottom always has: across = multiplies both sides by it.

  Board.prototype.bottomFor = function (t, touch) {
    var holder = t.piece;
    var bottom = t.piece.querySelector('[data-u]');
    t.bottomKind = 'u';
    if (!bottom) {
      // A fraction with a bracket in it ((x - 3)/2, 2/(4 - x)): its bottom is
      // the group's factor (data-k). The touch may be on a term inside its
      // top, so look up through the pieces round it (2026-12-04: the
      // bracket bottom was hard to grab).
      for (var el = t.piece; el && el !== this.live; el = el.parentNode) {
        var id = el.getAttribute && el.getAttribute('data-t');
        var found = id ? E.find(this.eq, +id) : null;
        if (found && !found.group && E.isGroup(found.term) && fractionGroup(found.term)) {
          holder = el;
          bottom = this.live.querySelector('[data-k="' + id + '"]');
          t.bottomKind = 'k';
          t.bottomId = +id;
          break;
        }
      }
    }
    if (!bottom || !bottom.getBoundingClientRect().width) { return; }
    t.bottom = bottom;
    if (t.offset[0] || t.offset[1]) { return; }
    var r = holder.getBoundingClientRect();
    t.pullingBottom = touch.clientY >= r.top + r.height * BOTTOM_ZONE;
  };

  // A bracket written as a fraction: over a bracket, or over a number or letter.
  function fractionGroup(group) {
    if (group.under) { return true; }
    return group.k.d > 1 || Object.keys(group.k.l || {}).some(function (v) { return group.k.l[v] < 0; });
  }

  Board.prototype.pullsBottom = function (t, dx, dy) {
    if (!t.bottom) { return false; }
    return t.pullingBottom || (dy > 0 && dy >= Math.abs(dx) * BOTTOM_FALL);
  };

  // The drag becomes the bottom's own: the same as touching it directly.
  Board.prototype.takeBottom = function (t) {
    if (t.bottomKind === 'k') {           // a fraction bracket's bottom: its factor
      t.kind = 'factor';
      t.piece = t.bottom;
      t.id = t.bottomId;
      return;
    }
    t.kind = 'coefficient';
    t.part = 'bottom';
    t.piece = t.bottom;
    t.id = +t.bottom.getAttribute('data-u');
  };

  // At the start of a drag: does this one pull the power?
  Board.prototype.pullsPower = function (t, dx, dy) {
    if (!t.power) { return false; }
    if (t.pulling) { return true; }
    return !!this.eq.positive && dy < 0 && -dy >= Math.abs(dx) * POWER_RISE;
  };

  Board.prototype.liftPower = function (t) {
    t.dragging = true;
    t.kind = 'power';
    t.term = t.piece;
    t.piece = t.power;
    var r = t.power.getBoundingClientRect();
    var base = this.stage.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'ak-float ak-power-float katex';
    f.innerHTML = '<span class="mord">' + (t.power.textContent || '2').replace(/\u200b/g, '') + '</span>';
    f.style.left = (r.left - base.left) / t.measure.rect - 6 + 'px';
    f.style.top = (r.top - base.top) / t.measure.rect - 8 + 'px';
    f.style.color = window.getComputedStyle(t.term).color;
    this.stage.appendChild(f);
    t.float = f;
    t.home = r;
    t.absorbed = [];
    t.power.classList.add('ak-lifted');
    this.hush();
  };

  // A root's \u221a lifted off it, the way a square's 2 is (liftPower): the
  // float is the sign alone, and the root under it dims.
  Board.prototype.liftRoot = function (t) {
    t.dragging = true;
    var r = t.piece.getBoundingClientRect();
    var base = this.stage.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'ak-float ak-power-float katex';
    f.innerHTML = '<span class="mord">\u221a</span>';
    f.style.left = (r.left - base.left) / t.measure.rect - 4 + 'px';
    f.style.top = (r.top - base.top) / t.measure.rect - 6 + 'px';
    f.style.color = window.getComputedStyle(t.piece).color;
    this.stage.appendChild(f);
    t.float = f;
    t.home = r;
    t.absorbed = [];
    t.piece.classList.add('ak-lifted');
    this.hush();
  };

  // Which move letting the power go makes: none until the finger has
  // carried it POWER_PULL from where it went down.
  Board.prototype.powerDrop = function (t, x, y) {
    var dx = x - (t.x + t.offset[0]), dy = y - (t.y + t.offset[1]);
    return Math.sqrt(dx * dx + dy * dy) >= POWER_PULL ? {kind: 'root', args: [t.id]} : null;
  };

  Board.prototype.moveTo = function (e) {
    var t = this.touch;
    if (!t || !t.piece) { return; }
    var touch = e.touches[0];
    var dx = touch.clientX - t.x, dy = touch.clientY - t.y;
    if (!t.dragging && Math.sqrt(dx * dx + dy * dy) < DRAG_START) { return; }
    e.preventDefault();
    if (!t.dragging) {
      if (t.kind === 'rootsign') { this.liftRoot(t); }
      else if (this.pullsPower(t, dx, dy)) { this.liftPower(t); }
      else {
        if (this.pullsBottom(t, dx, dy)) { this.takeBottom(t); }
        this.lift(t);
      }
    }
    // The float is drawn zoomed, so it moves by the finger's screen distance
    // divided by the zoom: it stays under the finger at any page zoom.
    var zoom = t.measure.zoom;
    t.float.style.transform = 'translate(' + dx / zoom + 'px,' + dy / zoom + 'px) scale(1.12)';
    var p = at(t, touch);
    this.carry(t, p[0], p[1], Math.sqrt(dx * dx + dy * dy) / zoom);
    if (t.absorbed.length) {
      this.say((t.gone ? 'they cancel out' : t.label) + ': let go to finish', true);
      return;
    }
    this.hover(p[0], p[1]);
  };

  // Where an element sits in the stage, in CSS pixels (as rectsOf).
  Board.prototype.rectIn = function (el) {
    var base = this.stage.getBoundingClientRect(), scale = measure(this.stage).rect;
    var r = el.getBoundingClientRect();
    return {left: (r.left - base.left) / scale, top: (r.top - base.top) / scale,
            width: r.width / scale, height: r.height / scale, html: el.outerHTML};
  };

  // Carrying: a dragged term passing over a like term in its place sucks
  // it up. The engine collects it into the carried term (which keeps its id)
  // in t.eq; the line only fades the piece, which flies into the finger.
  // 2026-12-04 (too eager): only once the finger has travelled
  // CARRY_START from where it picked up (so a neighbour is not taken at the
  // first touch), and only a term the finger actually passes over.
  Board.prototype.carry = function (t, x, y, travelled) {
    if (t.kind !== 'term' || t.gone || travelled < CARRY_START) { return; }
    var mine = E.find(t.eq, t.id);
    if (!mine || !E.isTerm(mine.term)) { return; }
    var els = this.live.querySelectorAll('[data-t]');
    for (var i = 0; i < els.length; i++) {
      var id = +els[i].getAttribute('data-t');
      if (id === t.id || t.absorbed.indexOf(id) >= 0) { continue; }
      var other = E.find(t.eq, id);
      if (!other || other.list !== mine.list || !E.like(other.term, mine.term)) { continue; }
      var r = els[i].getBoundingClientRect();
      var dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
      if (Math.sqrt(dx * dx + dy * dy) > CARRY_REACH) { continue; }
      var result = E.collect(t.eq, id, t.id);
      if (!result.ok) { continue; }
      t.eq = result.eq;
      t.label = t.label || result.label;
      t.absorbed.push(id);
      this.ghost(this.rectIn(els[i]), this.rectIn(t.float));
      els[i].classList.add('ak-absorbed');
      this.hideUnder(t);
      var now = E.find(t.eq, t.id);
      if (!now) { t.gone = true; }
      this.redrawFloat(t, now ? now.term : null);
      return;
    }
  };

  // The piece in the finger, drawn again as the term it has become.
  Board.prototype.redrawFloat = function (t, term) {
    var holder = document.createElement('span');
    var tex = term ? E.tex({left: [term], right: [], expression: true, subject: t.eq.subject,
                            tagLetters: t.eq.tagLetters}) : '0';
    window.katex.render(tex, holder, {displayMode: false, trust: true, strict: false, throwOnError: false});
    var inner = holder.querySelector('.katex-html');
    t.float.innerHTML = inner ? inner.innerHTML : holder.innerHTML;
    this.paint(t.float);
    t.float.classList.remove('ak-float-no');
    t.float.classList.add('ak-float-yes');
  };

  Board.prototype.lift = function (t) {
    t.dragging = true;
    var r = t.piece.getBoundingClientRect();
    // The lifted copy rides in the stage, placed against the stage's own
    // rect, never against the window: a fixed element drifted by the page's
    // scroll in a rebuilt web view (the page comes back scrolled), lifting
    // the piece well above the finger. Differences of two rects hold.
    var base = this.stage.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'ak-float katex';
    f.innerHTML = t.piece.outerHTML;
    f.style.left = (r.left - base.left) / t.measure.rect + 'px';
    f.style.top = (r.top - base.top) / t.measure.rect + 'px';
    f.style.color = window.getComputedStyle(t.piece).color;   // keep its family colour
    this.stage.appendChild(f);
    t.float = f;
    t.home = r;
    t.eq = this.eq;            // what the carried collects make (see carry)
    t.absorbed = [];
    t.piece.classList.add('ak-lifted');
    this.hush();
    var part = t.kind === 'bracket' ? 'bracket' : undefined;
    if ((t.kind === 'term' || t.kind === 'bracket') && E.divide(this.eq, t.id, part).ok) { this.showUnder(t); }
  };

  // The dashed bar under the other side: drop a lone 3x here to divide by 3.
  Board.prototype.showUnder = function (t) {
    var found = E.find(this.eq, t.id);
    var side = this.live.querySelector('[data-side="' + found.other + '"]');
    if (!side) { return; }
    var base = this.stage.getBoundingClientRect();
    var r = side.getBoundingClientRect();
    var bar = document.createElement('div');
    bar.className = 'ak-under';
    var scale = t.measure.rect;
    bar.style.left = ((r.left - base.left) / scale - 6) + 'px';
    bar.style.width = (r.width / scale + 12) + 'px';
    bar.style.top = ((r.bottom - base.top) / scale + 6) + 'px';
    bar.textContent = E.divide(this.eq, t.id, t.kind === 'bracket' ? 'bracket' : undefined).label;
    this.ghosts.appendChild(bar);
    t.under = bar;
  };

  Board.prototype.hideUnder = function (t) {
    if (t && t.under && t.under.parentNode) { t.under.parentNode.removeChild(t.under); }
  };

  // Which move a drop at (x, y) would make, or null for no move.
  Board.prototype.dropAt = function (t, x, y) {
    if (t.kind === 'power') { return this.powerDrop(t, x, y); }
    if (t.kind === 'pair') { return this.overSlots(x, y) ? this.pairMove(t.index) : null; }
    if (t.kind === 'rootsign') {           // the \u221a pulled far enough off: square both sides
      var rx = x - (t.x + t.offset[0]), ry = y - (t.y + t.offset[1]);
      return Math.sqrt(rx * rx + ry * ry) >= POWER_PULL ? {kind: 'square', args: [t.id]} : null;
    }
    if (t.kind === 'minus') {
      var mx = x - (t.x + t.offset[0]), my = y - (t.y + t.offset[1]);
      return Math.sqrt(mx * mx + my * my) >= POWER_PULL ? {kind: 'minus', args: [t.id]} : null;
    }
    var found = E.find(this.eq, t.id);
    if (!found) { return null; }
    // Put back on its own spot: changed your mind, no move. (The spot is
    // the piece's outline, not a circle round the finger, so a small piece
    // like the 3 in 3(x + 1) can still be dropped on the x right beside it.)
    var home = t.home;
    if (home && x >= home.left - HOME_MARGIN && x <= home.right + HOME_MARGIN &&
        y >= home.top - HOME_MARGIN && y <= home.bottom + HOME_MARGIN) { return null; }
    // Which side of = the finger is on (an expression has one side only).
    var equalsSign = this.live.querySelector('[data-eq]');
    var equals = equalsSign ? equalsSign.getBoundingClientRect() : null;
    var landing = !equals ? found.side : x < equals.left + equals.width / 2 ? 'left' : 'right';
    // One bracket of a pair dropped on the other: each of its terms
    // multiplies the other bracket, (x + 2)(x + 3) -> x(x + 3) + 2(x + 3).
    if (found.product && E.isGroup(found.term)) {
      var other = found.product.factors[1 - found.index];
      return this.overBracket(other.id, x, y, true)
          ? {kind: 'split', args: [found.product.id, t.id]} : null;
    }
    if (t.kind === 'front') {
      if (landing !== found.side) { return {kind: 'divide', args: [t.id, 'front']}; }
      // Into the bracket: anywhere past the 5, over the fraction.
      var whole = this.live.querySelector('[data-t="' + t.id + '"]');
      var w = whole ? whole.getBoundingClientRect() : null;
      var past = t.home ? t.home.right + 4 : 0;
      return w && x >= past && x <= w.right + NEAR_TERM / 2 && y >= w.top - NEAR_TERM / 2 &&
             y <= w.bottom + NEAR_TERM / 2 ? {kind: 'expand', args: [t.id, 'front']} : null;
    }
    if (t.kind === 'held') {
      if (landing !== found.side) { return {kind: 'divide', args: [t.id, 'held:' + t.index]}; }
      var onto = this.heldFactorAt(t.id, x, y, t.index);
      return onto !== null ? {kind: 'multiply', args: [t.id, t.index, onto]} : null;
    }
    if (t.kind === 'coefficient') {
      if (landing === found.side && E.held(found.term)) {
        var number = this.heldFactorAt(t.id, x, y, 0);
        return number !== null ? {kind: 'multiply', args: [t.id, 0, number]} : null;
      }
      return landing !== found.side ? {kind: 'divide', args: [t.id, t.part]} : null;
    }
    if (t.kind === 'factor') {
      if (landing !== found.side) { return {kind: 'divide', args: [t.id, 'factor']}; }
      // The 4 of 4(x - 1)(x + 3) goes into the bracket it is dropped on.
      if (E.isProduct(found.term)) {
        var factors = found.term.factors;
        for (var f = 0; f < factors.length; f++) {
          if (this.overBracket(factors[f].id, x, y, true)) {
            return {kind: 'absorb', args: [t.id, factors[f].id]};
          }
        }
        return null;
      }
      return this.overBracket(t.id, x, y) ? {kind: 'expand', args: [t.id]} : null;
    }
    if (t.kind === 'bracket') {
      // The bracket alone across = divides both sides by it (subject boards;
      // elsewhere the engine says why not).
      return landing !== found.side ? {kind: 'divide', args: [t.id, 'bracket']} : null;
    }
    if (landing !== found.side) {
      var below = y > equals.top + equals.height / 2 + equals.height * UNDER_ZONE;
      if (t.under && below) { return {kind: 'divide', args: [t.id]}; }
      return {kind: 'across', args: [t.id]};
    }
    // Heading for a like term beside it: collect. The most common move,
    // so it snaps on intent rather than waiting for an exact drop.
    var like = this.likeAhead(t, found, x, y);
    if (like !== null) { return {kind: 'collect', args: [t.id, like]}; }
    var onto = this.termNear(x, y, t.id);
    if (onto === null || !E.isTerm(found.term)) { return null; }
    var target = E.find(this.eq, onto);
    // Like terms collect. Unlike pieces in the same place factorise: the
    // side, or inside one bracket the bracket (2(x\u00b2 + 4x + 3) ->
    // 2(x + 1)(x + 3)). When there is nothing to factorise, or the piece
    // dropped on is a bracket, the two swap places, so a student can write
    // a side in any order.
    if (target.list === found.list && !found.product && !E.like(target.term, found.term)) {
      var factorise = null;
      if (E.isTerm(target.term)) {
        factorise = found.group ? {kind: 'factorise', args: [found.group.id]}
                                : {kind: 'factorise', args: [found.side, this.factoriseReach(found, target)]};
      }
      if (factorise && E.play(this.eq, factorise).ok) { return factorise; }
      return {kind: 'reorder', args: [t.id, onto]};
    }
    return {kind: 'collect', args: [t.id, onto]};
  };

  // The number of a held term under (x, y), not the one being dragged:
  // its index (0 the coefficient), or null.
  Board.prototype.heldFactorAt = function (id, x, y, skip) {
    var els = this.live.querySelectorAll('[data-m="' + id + '"], [data-c="' + id + '"]');
    for (var i = 0; i < els.length; i++) {
      var index = els[i].hasAttribute('data-m') ? +els[i].getAttribute('data-mi') : 0;
      if (index === skip) { continue; }
      var r = els[i].getBoundingClientRect();
      if (x >= r.left - NEAR_TERM / 2 && x <= r.right + NEAR_TERM / 2 &&
          y >= r.top - NEAR_TERM / 2 && y <= r.bottom + NEAR_TERM / 2) { return index; }
    }
    return null;
  };

  // Which terms a factorise drag acts on (the board's policy; the engine
  // factorises whatever it is given). Everything from the start of the
  // side up to the further right of the two pieces: in 2x\u00b2 - 4x + 8,
  // 4x onto 2x\u00b2 takes 2x\u00b2 - 4x, and 8 onto 4x takes all three.
  Board.prototype.factoriseReach = function (found, target) {
    var last = Math.max(found.index, target.index);
    return found.list.slice(0, last + 1).map(function (t) { return t.id; });
  };

  // Is (x, y) inside the bracket with this id: past its own factor, over
  // the terms it multiplies? Dropping the factor back beside the bracket
  // is not an expand.
  // whole: anywhere over the bracket counts (a bracket of a pair, which
  // has no factor of its own).
  Board.prototype.overBracket = function (id, x, y, whole) {
    var el = this.live.querySelector('[data-t="' + id + '"]');
    var factor = this.live.querySelector('[data-k="' + id + '"]');
    if (!el || (!factor && !whole)) { return false; }
    var r = el.getBoundingClientRect();
    var inside = whole ? r.left - NEAR_TERM / 2 : factor.getBoundingClientRect().right + 4;
    return x >= inside && x <= r.right + NEAR_TERM / 2 &&
           y >= r.top - NEAR_TERM / 2 && y <= r.bottom + NEAR_TERM / 2;
  };

  // The like term (same letters and powers, same side or bracket) the finger
  // is heading for: measured along the line from where the piece started
  // to each like term. Null when none is clearly ahead.
  Board.prototype.likeAhead = function (t, found, x, y) {
    if (!E.isTerm(found.term) || !t.home) { return null; }
    var hx = t.home.left + t.home.width / 2, hy = t.home.top + t.home.height / 2;
    var best = null, bestProgress = SNAP_PROGRESS;
    for (var i = 0; i < found.list.length; i++) {
      var other = found.list[i];
      if (other.id === t.id || !E.like(other, found.term)) { continue; }
      var el = this.live.querySelector('[data-t="' + other.id + '"]');
      if (!el) { continue; }
      var r = el.getBoundingClientRect();
      var dx = r.left + r.width / 2 - hx, dy = r.top + r.height / 2 - hy;
      var length = Math.sqrt(dx * dx + dy * dy) || 1;
      var along = ((x - hx) * dx + (y - hy) * dy) / (length * length);
      var drift = Math.abs((x - hx) * dy - (y - hy) * dx) / length;
      if (along > bestProgress && drift < SNAP_DRIFT) { best = other.id; bestProgress = along; }
    }
    return best;
  };

  // The term under or near a point (not the one being dragged).
  Board.prototype.termNear = function (x, y, skip) {
    var best = null, bestDistance = NEAR_TERM;
    var els = this.live.querySelectorAll('[data-t]');
    for (var i = 0; i < els.length; i++) {
      var id = +els[i].getAttribute('data-t');
      if (id === skip) { continue; }
      var r = els[i].getBoundingClientRect();
      var dx = Math.max(r.left - x, 0, x - r.right);
      var dy = Math.max(r.top - y, 0, y - r.bottom);
      var distance = Math.sqrt(dx * dx + dy * dy);
      if (distance <= bestDistance) { best = id; bestDistance = distance; }
    }
    return best;
  };

  // DEBUG_TOUCH: a red dot where the board measures the finger, and a line
  // over the board with the touch's anchor offset, the page zoom and scroll,
  // and the move it would make. If the dot is not
  // under the finger, the touch maths is wrong; if it is, the move rules are.
  Board.prototype.debugTouch = function (x, y, move) {
    if (!DEBUG_TOUCH) { return; }
    var base = this.stage.getBoundingClientRect();
    var dot = this.dot;
    if (!dot) {
      dot = this.dot = document.createElement('div');
      dot.style.cssText = 'position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;' +
        'border-radius:6px;background:#ff3b30;z-index:60;pointer-events:none';
      this.stage.appendChild(dot);
    }
    var t = this.touch;
    dot.style.left = (x - base.left) / t.measure.rect + 'px';
    dot.style.top = (y - base.top) / t.measure.rect + 'px';
    var line = this.debugLine;
    if (!line) {
      line = this.debugLine = document.createElement('div');
      line.style.cssText = 'font:12px/1.3 -apple-system,sans-serif;color:#ff7b72;text-align:center';
      this.el.insertBefore(line, this.el.firstChild);
    }
    line.textContent = 'offset ' + Math.round(t.offset[0]) + ',' + Math.round(t.offset[1]) +
      ' \u00b7 zoom ' + t.measure.zoom.toFixed(2) + ' rect ' + t.measure.rect.toFixed(2) +
      ' \u00b7 at ' + Math.round(x) + ',' + Math.round(y) +
      ' \u00b7 scroll ' + Math.round(window.pageYOffset) +
      ' \u00b7 ' + (move ? move.kind : 'no move');
  };

  Board.prototype.hover = function (x, y) {
    if (this.touch.kind === 'pair') {       // no verdict before it is tried
      var on = !!this.dropAt(this.touch, x, y);
      if (this.slots) { this.slots.classList.toggle('ak-slots-on', on); }
      this.say(on ? 'Let go to try it' : 'Drop it on the brackets', true);
      return;
    }
    var move = this.dropAt(this.touch, x, y);
    this.debugTouch(x, y, move);
    var verdict = move ? E.play(this.eq, move) : null;
    var float = this.touch.float;
    float.classList.toggle('ak-float-yes', !!(verdict && verdict.ok));
    float.classList.toggle('ak-float-no', !!(verdict && !verdict.ok));
    var targets = this.live.querySelectorAll('.ak-target, .ak-target-times');
    for (var i = 0; i < targets.length; i++) { targets[i].classList.remove('ak-target', 'ak-target-times'); }
    var lit = null;
    if (move && verdict.ok && move.kind === 'collect') { lit = '[data-t="' + move.args[1] + '"]'; }
    if (move && verdict.ok && move.kind === 'multiply') {
      lit = move.args[2] === 0 ? '[data-c="' + move.args[0] + '"]'
                               : '[data-m="' + move.args[0] + '"][data-mi="' + move.args[2] + '"]';
    }
    if (move && verdict.ok && move.kind === 'expand') { lit = '[data-t="' + move.args[0] + '"]'; }
    if (move && verdict.ok && move.kind === 'split') {
      var pair = E.find(this.eq, move.args[0]).term.factors;
      lit = '[data-t="' + (pair[0].id === move.args[1] ? pair[1].id : pair[0].id) + '"]';
    }
    if (move && verdict.ok && move.kind === 'absorb') { lit = '[data-t="' + move.args[1] + '"]'; }
    if (move && verdict.ok && move.kind === 'factorise') {
      lit = typeof move.args[0] === 'number' ? '[data-t="' + move.args[0] + '"]'
          : move.args[1] ? move.args[1].map(function (id) { return '[data-t="' + id + '"]'; }).join(',')
          : '[data-side="' + move.args[0] + '"]';
    }
    var lights = lit ? this.live.querySelectorAll(lit) : [];
    var look = move && ADDING_MOVES.indexOf(move.kind) >= 0 ? 'ak-target' : 'ak-target-times';
    for (var l = 0; l < lights.length; l++) { lights[l].classList.add(look); }
    if (this.touch.under) {
      this.touch.under.classList.toggle('ak-under-on', !!(move && move.kind === 'divide'));
    }
    // Say what letting go here would do (or why it cannot), before it happens.
    if (verdict) { this.say(verdict.ok ? verdict.label : verdict.reason, true); }
    else { this.hush(); }
  };

  Board.prototype.up = function (e) {
    this.lastTouch = Date.now();
    var t = this.touch;
    this.touch = null;
    if (!t) { return; }
    if (t.dragging && t.absorbed.length) {
      // Let go after carrying: every collect it made is one step.
      e.preventDefault();
      t.piece.classList.remove('ak-lifted');
      this.hideUnder(t);
      if (t.float.parentNode) { t.float.parentNode.removeChild(t.float); }
      this.history.push({eq: this.eq, label: t.label + (t.absorbed.length > 1 ? ' \u00d7' + t.absorbed.length : '')});
      this.eq = this.landCarried(t, at(t, e.changedTouches[0])[0]);
      this.ahead = [];
      this.selected = null;
      this.hush();
      this.draw({effects: {}});
      return;
    }
    if (t.dragging) {
      e.preventDefault();
      var touch = e.changedTouches[0];
      var p = at(t, touch);
      var move = this.dropAt(t, p[0], p[1]);
      var float = t.float;
      t.piece.classList.remove('ak-lifted');
      this.hideUnder(t);
      this.hush();
      if (move && this.play(move)) {
        float.parentNode.removeChild(float);
      } else {
        if (move) { this.say(E.play(this.eq, move).reason); }
        float.style.transition = 'transform ' + SNAP_BACK_MS + 'ms ease';
        float.style.transform = '';
        setTimeout(function () { if (float.parentNode) { float.parentNode.removeChild(float); } },
                   SNAP_BACK_MS + 30);
      }
      return;
    }
    if (this.tapAt(t.target)) { e.preventDefault(); }
  };

  // Where a carried term lands: in its place, at the spot the finger let
  // go (2026-12-04: where the last piece lands was hard to predict;
  // it stayed where it was picked up). The terms left in its list are
  // still drawn where they were, so the finger is placed among their
  // middles. Signs ride with the terms, so any order reads the same.
  Board.prototype.landCarried = function (t, x) {
    var found = !t.gone && E.find(t.eq, t.id);
    if (!found || !E.isTerm(found.term)) { return t.eq; }
    var others = found.list.filter(function (item) { return item.id !== t.id; });
    var slot = 0;
    for (var i = 0; i < others.length; i++) {
      var el = this.live.querySelector('[data-t="' + others[i].id + '"]');
      if (!el) { continue; }
      var r = el.getBoundingClientRect();
      if (x > r.left + r.width / 2) { slot = i + 1; }
    }
    found.list.splice(found.index, 1);
    found.list.splice(slot, 0, found.term);
    return t.eq;
  };

  Board.prototype.cancel = function () {
    var t = this.touch;
    this.touch = null;
    if (t && t.float && t.float.parentNode) { t.float.parentNode.removeChild(t.float); }
    if (t && t.piece) { t.piece.classList.remove('ak-lifted'); }
    this.hideUnder(t);
    if (t && t.absorbed && t.absorbed.length) { this.draw(null); }   // bring the faded pieces back
  };

  // A tap: a tool, a pill, =, or a term. True when the board used it.
  Board.prototype.tapAt = function (target) {
    var tool = closest(target, 'data-ak-tool');
    if (tool) {
      var name = tool.getAttribute('data-ak-tool');
      if (name === 'undo') { this.undo(); }
      if (name === 'restart') { this.restart(); this.hush(); this.draw(null); }
      if (name === 'tape') { this.showTape(!!this.tapeHidden); }
      return true;
    }
    var back = closest(target, 'data-ak-step');
    if (back) {
      this.backTo(+back.getAttribute('data-ak-step'));
      return true;
    }
    var forward = closest(target, 'data-ak-forward');
    if (forward) {
      this.forwardTo(+forward.getAttribute('data-ak-forward'));
      return true;
    }
    var pill = closest(target, 'data-ak-move');
    if (pill) {
      this.play(this.moves[+pill.getAttribute('data-ak-move')]);
      return true;
    }
    var quadTool = closest(target, 'data-ak-quad');
    if (quadTool) {
      var what = quadTool.getAttribute('data-ak-quad');
      if (what === 'open') { this.quadOpen = true; this.drawQuad(); }
      if (what === 'close') { this.quadOpen = false; this.drawQuad(); }
      if (what === 'zero') { this.play({kind: 'zero'}); }
      if (what === 'takeout') {
        var q = E.quadraticZero(this.eq);
        if (q) { this.play({kind: 'factorise', args: [q.side]}); }
      }
      return true;
    }
    var chip = closest(target, 'data-ak-pair');
    if (chip) {
      this.play(this.pairMove(+chip.getAttribute('data-ak-pair')));
      return true;
    }
    if (closest(target, 'data-eq')) {
      this.play({kind: 'swap'});
      return true;
    }
    // A tap on a minus takes it out as -1, as a drag does.
    var minusSign = closest(target, 'data-s');
    if (minusSign) {
      this.play({kind: 'minus', args: [+minusSign.getAttribute('data-s')]});
      return true;
    }
    // Powers are worked out before anything multiplies (2026-12-04:
    // 3\u00b2 \u00d7 5 is 9 \u00d7 5 first). A tap on a held number with a power
    // works out that one; a tap on a \u00d7 or the term works out the first.
    var heldNumber = closest(target, 'data-m');
    if (heldNumber && this.powerTap(+heldNumber.getAttribute('data-m'), +heldNumber.getAttribute('data-mi'))) {
      return true;
    }
    // A tap on the \u00d7 between two held numbers multiplies those two (ma
    // and mi, either side of it; older boards name only the one after).
    var sign = closest(target, 'data-mx');
    if (sign) {
      var signId = +sign.getAttribute('data-mx');
      var after = +sign.getAttribute('data-mi');
      var beforeIt = sign.hasAttribute('data-ma') ? +sign.getAttribute('data-ma') : after - 1;
      if (this.powerTap(signId, beforeIt) || this.powerTap(signId, after)) { return true; }
      this.play({kind: 'multiply', args: [signId, beforeIt, after]});
      return true;
    }
    // A tap on a square root alone on its side squares both sides (the root
    // is tagged data-b; 2026-12-04, changing the subject).
    var rootEl = closest(target, 'data-b');
    if (rootEl) {
      var square = {kind: 'square', args: [+rootEl.getAttribute('data-b')]};
      if (E.play(this.eq, square).ok) { this.play(square); return true; }
    }
    var term = closest(target, 'data-t');
    if (term) {
      var id = +term.getAttribute('data-t');
      var found = E.find(this.eq, id);
      // A named value (sin 30\u00b0) becomes its number on a tap: 1/2.
      var value = found ? E.valueMove(this.eq, id) : null;
      if (value && E.play(this.eq, value).ok) {
        this.play(value);
        return true;
      }
      // Held numbers multiply on a tap: 2 \u00d7 3w becomes 6w (a power first).
      if (found && E.held(found.term)) {
        if (this.powerTap(id, E.firstPower(found.term))) { return true; }
        this.play({kind: 'multiply', args: [id]});
        return true;
      }
      // A fraction that can be simplified simplifies on a tap.
      if (found && E.simplify(this.eq, id).ok) {
        this.play({kind: 'simplify', args: [id]});
        return true;
      }
      // A second term tapped while one is picked: when the two may trade
      // places (the same side, or the same bracket) they swap, 3b + 2a ->
      // 2a + 3b; when they may not, the new one is picked instead.
      if (found && this.selected !== null && this.selected !== id) {
        var swap = {kind: 'reorder', args: [this.selected, id]};
        if (E.play(this.eq, swap).ok) {
          this.play(swap);
          return true;
        }
      }
      this.selected = this.selected === id ? null : id;
      this.hush();
      this.drawPills();
      this.markSelected();
      return true;
    }
    if (closest(target, 'data-side') || target === this.live) {
      this.selected = null;
      this.drawPills();
      this.markSelected();
      return true;
    }
    return false;
  };

  // Work out held number index of term id when it has a power (3\u00b2 -> 9).
  // True when it did.
  Board.prototype.powerTap = function (id, index) {
    if (!index) { return false; }
    var move = {kind: 'power', args: [id, index]};
    if (!E.play(this.eq, move).ok) { return false; }
    this.play(move);
    return true;
  };

  // --- Quadratics (2026-12-04, phase 1) ----------------------------------------
  //
  // Under a quadratic = 0 the board offers Factorise: empty brackets and a
  // chip for every factor pair of the end number (E.factorPairs). A chip
  // dragged (or tapped) onto the brackets is tried (E.pair): a miss shows
  // what that pair expands to beside the target, its wrong parts red, and
  // the chip greys; a match becomes the line. x\u00b2 + 5x = 0 offers Take x
  // out. Brackets = 0 offer Each bracket = 0 (E.zero): the board splits
  // into small boards (Board with child), one per bracket, solved apart;
  // once all are, the board is solved: x = -2 or x = -3.

  var MISS_COLOUR = '#ff7b72';

  Board.prototype.drawQuad = function () {
    if (!this.quadBox) { return; }
    var quad = E.quadraticZero(this.eq);
    var key = quad ? [quad.a, quad.b, quad.c].join(',') : '';
    if (key !== this.quadKey) { this.quadKey = key; this.tried = {}; this.quadOpen = false; }
    var html = '';
    if (this.eq.or) {
      html = '';
    } else if (quad && quad.a === 1 && quad.c !== 0) {
      if (!this.quadOpen) {
        html = '<span class="ak-pill" data-ak-quad="open">Factorise</span>';
      } else {
        var pairs = E.factorPairs(quad.c), tried = this.tried || {};
        html = '<div class="ak-slots" data-ak-slots></div>' +
               '<div class="ak-pairs">' + pairs.map(function (pq, i) {
                 return '<span class="ak-pair' + (tried[pq.join(',')] ? ' ak-tried' : '') + '" data-ak-pair="' + i + '">' +
                        pq.map(function (n) { return String(n).replace('-', '\u2212'); }).join(' \u00d7 ') + '</span>';
               }).join('') + '</div>' +
               '<div class="ak-check"></div>' +
               '<span class="ak-tool" data-ak-quad="close">Close</span>';
      }
    } else if (quad && quad.c === 0) {
      html = '<span class="ak-pill" data-ak-quad="takeout">Take ' + quad.v + ' out</span>';
    } else if (E.zero(this.eq).ok) {
      html = '<span class="ak-pill" data-ak-quad="zero">Each bracket = 0</span>';
    }
    this.quadBox.innerHTML = html;
    this.slots = this.quadBox.querySelector('[data-ak-slots]');
    if (this.slots && quad) {
      var box = '\\boxed{\\phantom{0}}';
      render(this.slots, '(' + quad.v + '\\;' + box + ')(' + quad.v + '\\;' + box + ')');
    }
    this.pairs = quad && quad.c ? E.factorPairs(quad.c) : [];
  };

  Board.prototype.pairMove = function (index) {
    var pq = (this.pairs || [])[index];
    return pq ? {kind: 'pair', args: [pq[0], pq[1]]} : null;
  };

  Board.prototype.overSlots = function (x, y) {
    if (!this.slots) { return false; }
    var r = this.slots.getBoundingClientRect(), m = NEAR_TERM;
    return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
  };

  // A tried pair beside the target: x\u00b2 + 5x + 6 against x\u00b2 + 6x + 8,
  // the parts that do not match in red. The chip greys out.
  Board.prototype.showTry = function (move, tried) {
    var quad = E.quadraticZero(this.eq);
    if (!quad) { return; }
    this.tried = this.tried || {};
    this.tried[move.args.join(',')] = true;
    this.quadOpen = true;
    this.drawQuad();
    var check = this.quadBox.querySelector('.ak-check');
    if (!check) { return; }
    function part(n, word, wrong) {
      if (!n) { return ''; }
      var shown = (n < 0 ? '-' : '+') + '\\,' + (Math.abs(n) === 1 && word ? '' : String(Math.abs(n))) + word;
      return wrong ? '\\textcolor{' + MISS_COLOUR + '}{' + shown + '}' : shown;
    }
    var v = quad.v;
    var p = move.args[0], q = move.args[1];
    function bracket(n) { return '(' + v + (n < 0 ? ' - ' + (-n) : ' + ' + n) + ')'; }
    var made = v + '^{2}' + part(tried.b, v, tried.middle) + part(tried.c, '', tried.end);
    var want = v + '^{2}' + part(quad.b, v, false) + part(quad.c, '', false);
    check.innerHTML = '<div></div><div class="ak-want"></div>';
    var options = {displayMode: false, trust: true, strict: false, throwOnError: false};
    window.katex.render(bracket(p) + bracket(q) + ' = ' + made, check.firstChild, options);
    window.katex.render('\\text{need }' + want, check.lastChild, options);
  };

  // The note as maths (a pair that works: (x + 2)(x + 3) = x\u00b2 + 5x + 6 \u2713).
  Board.prototype.sayTex = function (tex) {
    var holder = document.createElement('span');
    window.katex.render(tex, holder, {throwOnError: false, trust: true, strict: false});
    this.note.innerHTML = '';
    this.note.appendChild(holder);
    this.note.classList.add('ak-note-on');
  };

  // The small boards of a split: made when the board's equation has eq.or,
  // gone again on Undo.
  Board.prototype.drawOr = function () {
    if (!this.orBox) { return; }
    var parts = this.eq.or;
    if (!parts) {
      if (this.children) { this.orBox.innerHTML = ''; this.children = null; }
      return;
    }
    if (this.children) { return; }
    var self = this;
    this.orBox.innerHTML = '';
    this.children = parts.map(function (part, i) {
      if (i) {
        var word = document.createElement('div');
        word.className = 'ak-or-word';
        word.textContent = 'or';
        self.orBox.appendChild(word);
      }
      var el = document.createElement('div');
      el.className = 'ak-board ak-child';
      self.orBox.appendChild(el);
      var child = new Board(el, {eq: part, child: true, colours: self.letterColours, lead: self.lead});
      el.addEventListener('ak-solved', function () { self.checkOr(); });
      return child;
    });
    this.checkOr();             // x(x + 5) = 0 splits into x = 0, already solved
  };

  // Every small board solved: the whole board is, x = -2 or x = -3.
  Board.prototype.checkOr = function () {
    if (!this.children) { return; }
    var answer = E.solvedOr(this.children.map(function (child) { return child.eq; }));
    if (!answer) { return; }
    this.el.classList.add('ak-solved');
    this.say('Solved: ' + answer.letter + ' = ' + answer.value.replace(/-/g, '\u2212'), true);
    this.sayTex('\\text{Solved: }' + answer.letter + ' = ' + answer.answers.map(function (a) {
      return a.value.replace('-', '\u2212');
    }).join('\\text{ or }'));
    if (window.CustomEvent) {
      this.el.dispatchEvent(new CustomEvent('ak-solved', {bubbles: !this.child,
        detail: {letter: answer.letter, value: answer.value}}));
    }
  };

  // --- Finding boards ---------------------------------------------------------

  function wake() {
    if (!window.katex || !window.AlgebraEngine) { return; }
    var all = document.querySelectorAll('[data-ak-board]');
    var keepers = window.ekKeepers = window.ekKeepers || {};
    for (var i = 0; i < all.length; i++) {
      if (all[i].hasAttribute('data-ak-ready')) { continue; }
      all[i].setAttribute('data-ak-ready', '1');
      try {
        var text = all[i].getAttribute('data-ak-board');
        var board = new Board(all[i], JSON.parse(text));
        all[i].akBoard = board;   // a host page (touchmaths) reaches the board here
        // Keyed by place and question, so a new question never takes an
        // old board's working.
        keepers['ak-board ' + i + ' ' + text] = board;
      } catch (error) {
        all[i].textContent = 'Board failed: ' + error;
      }
    }
  }

  // A resize changes every board's room: fit each line again.
  var resizing = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizing);
    resizing = setTimeout(function () {
      var all = document.querySelectorAll('[data-ak-board]');
      for (var i = 0; i < all.length; i++) { if (all[i].akBoard) { all[i].akBoard.refit(); } }
    }, 150);
  });

  new MutationObserver(wake).observe(document.documentElement, {childList: true, subtree: true});
  if (document.readyState !== 'loading') { wake(); }
  else { document.addEventListener('DOMContentLoaded', wake); }
})();
