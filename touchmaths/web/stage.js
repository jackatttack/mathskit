/* touchmaths stage: plays a question onto the board, a step per tap.
   Role: present, run · Part of: touchmaths/stage

   Takes: any element with data-tm-question holding a question as JSON
   (touchmaths/perimeter.py and formulas.py describe them; page.py adds
   board, the algebrakit board shape the question ends on). Gives nothing
   back to Python.

   A question carries its own script, a list of steps written in Python
   (touchmaths/contracts.py): [{kind: 'figure'}, {kind: 'imply', side:
   's3'}, ...]. The stage plays it a step per tap. Step kinds plug in
   (figure.js, chips.js; question, drop and board live here):

       TouchStage.step(kind, {
         build: function (parts, q) { ... },               // once, if the script uses it
         play: function (parts, q, step, quick, done) { ... },
         clear: function (parts) { ... }                   // optional: wipe last step's marks
       });

   A step plays, then calls done; with quick it jumps to its end with no
   animation (restoring after a rebuild). The first step plays by itself,
   each tap plays the next.

   The core gives every question its statement, caption, tray (where the
   board lands) and hint, the tap to step, and the step kept across a
   rebuilt web view: one keeper, window.ekKeepers.touchmaths, keeps
   {question key: steps done}. Taps inside the board or on a chip belong
   to them. TouchStage.kit holds the helpers step kinds share.

   A tap while a step is still playing finishes that step at once: later,
   tween and fly keep a list of what is pending, and rush() runs it all
   straight away (timers fire, slides jump to their end, flying copies go).
   So rapid taps run through a question as fast as wanted.

   Holds no maths: Python worked everything out. Fly positions come from
   element rects divided by the page's scale, so pinch zoom is safe. */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var TAP_TO_STEP = true;    // true: each tap plays the next step; false: plays straight through
  var AUTO_GAP_MS = 1400;    // with TAP_TO_STEP false: rest between steps
  var START_MS = 400;        // pause before the first step plays
  var TAP_SLOP = 12;         // px a finger may move and still count as a tap
  var HINT = 'Tap to continue ▸';
  var AUTO_KINDS = ['chips'];  // steps that follow on with no tap: the chips come out with the board
  var AUTO_PAUSE_MS = 250;   // rest before a step that follows on by itself

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var kinds = {};            // step kind -> {build, play, clear}
  var plays = {};            // question key -> the live Play
  var waiting = {};          // question key -> steps done, restored before the question started

  // ---- Helpers step kinds share (TouchStage.kit) ------------------------------
  function make(tag, cls, parent) {
    var el = document.createElement(tag);
    if (cls) { el.className = cls; }
    if (parent) { parent.appendChild(el); }
    return el;
  }

  function svg(tag, attrs, parent) {
    var el = document.createElementNS(SVG_NS, tag);
    for (var key in attrs) { if (attrs.hasOwnProperty(key)) { el.setAttribute(key, attrs[key]); } }
    if (parent) { parent.appendChild(el); }
    return el;
  }

  function tex(el, source) {
    if (window.katex) {
      try {
        window.katex.render(String(source), el, {throwOnError: false, trust: true, strict: false});
        return;
      } catch (e) { /* fall through */ }
    }
    el.textContent = source;
  }

  function renderTex(root) {
    var spots = root.querySelectorAll('[data-tex]');
    for (var i = 0; i < spots.length; i++) { tex(spots[i], spots[i].getAttribute('data-tex')); }
  }

  function piece(item, parent) {
    var el = make('span', 'tm-piece', parent);
    el.setAttribute('data-family', item.family || '');
    tex(el, item.tex);
    return el;
  }

  // ---- Pending animation, so a tap can finish a step (rush) --------------------
  var pending = [];          // [{timer, finish}] in the order they were started
  var rushing = false;

  function hold(finish, timer) {
    var entry = {timer: timer || null, finish: finish};
    pending.push(entry);
    return entry;
  }

  function release(entry) {
    var at = pending.indexOf(entry);
    if (at >= 0) { pending.splice(at, 1); }
  }

  // Finish everything pending now; anything it starts runs at once too.
  function rush() {
    rushing = true;
    try {
      while (pending.length) {
        var entry = pending.shift();
        if (entry.timer) { clearTimeout(entry.timer); }
        entry.finish();
      }
    } finally {
      rushing = false;
    }
  }

  // Run fn after ms, or at once when quick or rushing.
  function later(ms, fn, quick) {
    if (quick || rushing) { fn(); return; }
    var entry = hold(fn);
    entry.timer = setTimeout(function () { release(entry); fn(); }, ms);
  }

  // Call step(t) with t easing from 0 to 1 over ms, then done.
  function tween(ms, step, done, quick) {
    if (quick || rushing || !window.requestAnimationFrame) { step(1); done(); return; }
    var begin = null, stopped = false;
    var entry = hold(function () { stopped = true; step(1); done(); });
    function frame(now) {
      if (stopped) { return; }
      if (begin === null) { begin = now; }
      var t = Math.min(1, (now - begin) / ms);
      step(t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
      if (t < 1) { window.requestAnimationFrame(frame); } else { stopped = true; release(entry); done(); }
    }
    window.requestAnimationFrame(frame);
  }

  function overlaps(a, b) {
    return a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
  }

  // Where flying copies ride: the question's own layer (stage.tmLayer, made
  // in build), outside the two-column grid, so a copy is placed against a
  // plain box, not a grid. origin is the layer's top-left on the page and
  // scale the page's zoom, so pinch zoom is safe. Read afresh each frame.
  function frame(stage) {
    var layer = stage.tmLayer || stage;
    var holder = stage.tmLayer ? layer.parentNode : stage;
    var box = holder.getBoundingClientRect();
    return {layer: layer, origin: layer.getBoundingClientRect(),
            scale: holder.offsetWidth ? box.width / holder.offsetWidth : 1};
  }

  // A copy of el placed on the layer exactly over el (el stays where it is).
  function placeCopy(stage, el) {
    var f = frame(stage), a = el.getBoundingClientRect();
    var copy = el.cloneNode(true);
    copy.classList.add('tm-flying');
    copy.style.left = ((a.left - f.origin.left) / f.scale) + 'px';
    copy.style.top = ((a.top - f.origin.top) / f.scale) + 'px';
    copy.style.transform = 'none';
    copy.style.webkitTransform = 'none';
    copy.style.transition = 'none';
    copy.style.webkitTransition = 'none';
    copy.style.transformOrigin = '0 0';
    copy.style.webkitTransformOrigin = '0 0';
    f.layer.appendChild(copy);
    return {copy: copy, stage: stage, rect: a,
            x: (a.left - f.origin.left) / f.scale, y: (a.top - f.origin.top) / f.scale};
  }

  function removeCopy(lifted) {
    if (lifted.copy.parentNode) { lifted.copy.parentNode.removeChild(lifted.copy); }
  }

  // Move the copy t of the way to toEl, reading where toEl is now: a target
  // still settling (a board laying out, its fonts arriving) is chased to
  // where it ends up, not where it was when the flight began. With grow the
  // copy scales to toEl's height, centred on it; else top-left onto top-left.
  function chase(lifted, toEl, t, grow) {
    var f = frame(lifted.stage), a = lifted.rect, b = toEl.getBoundingClientRect();
    var size = grow && a.height ? b.height / a.height : 1;
    var left = grow ? b.left + b.width / 2 - a.width * size / 2 : b.left;
    var dx = (left - f.origin.left) / f.scale - lifted.x;
    var dy = (b.top - f.origin.top) / f.scale - lifted.y;
    var move = 'translate(' + (t * dx) + 'px,' + (t * dy) + 'px) scale(' + (1 + t * (size - 1)) + ')';
    lifted.copy.style.transform = move;
    lifted.copy.style.webkitTransform = move;
  }

  // A copy of fromEl flies over the stage to where toEl sits, then goes.
  function fly(stage, fromEl, toEl, ms) {
    if (rushing) { return; }   // a rushed step skips the flight; the landing shows at once
    var lifted = placeCopy(stage, fromEl);
    tween(ms, function (t) { chase(lifted, toEl, t, false); }, function () { removeCopy(lifted); });
  }

  // A copy of el lifted onto the stage, exactly over el (el stays where it is).
  function lift(stage, el) {
    var lifted = placeCopy(stage, el);
    lifted.copy.style.width = (lifted.rect.width / frame(stage).scale) + 'px';
    return lifted;
  }

  // The lifted copy flies onto toEl and grows (or shrinks) to its height,
  // centred on it, then goes: the real thing is waiting underneath.
  function flyTo(lifted, toEl, ms) {
    if (rushing || !toEl) { removeCopy(lifted); return; }
    tween(ms, function (t) { chase(lifted, toEl, t, true); }, function () { removeCopy(lifted); });
  }

  // The board's live equation once board.js has drawn it, or null after a
  // while (cb gets it either way).
  function waitLive(parts, cb, tries) {
    tries = tries || 0;
    var live = parts.tray.querySelector('.ak-live');
    if (live && live.offsetWidth) { cb(live); return; }
    if (tries > 40) { cb(null); return; }
    setTimeout(function () { waitLive(parts, cb, tries + 1); }, 40);
  }

  // The board arrives: built at once but hidden (so its layout is real),
  // the lifted piece flies onto its live equation, and the board fades in
  // under it as it lands (stage.css .tm-arriving).
  function arrive(parts, q, words, shape, lifted, quick, done) {
    handoff(parts, q, words, shape);
    if (!lifted || quick) {
      if (lifted && lifted.copy.parentNode) { lifted.copy.parentNode.removeChild(lifted.copy); }
      done();
      return;
    }
    parts.tray.classList.add('tm-arriving');
    waitLive(parts, function (live) {
      // Land on the typeset equation itself, not the padded line around it.
      flyTo(lifted, live && (live.querySelector('.katex') || live), DROP_MS);
      later(live ? DROP_MS : 0, function () {
        parts.tray.classList.remove('tm-arriving');
        done();
      }, rushing);
    });
  }
  function caption(parts, html) {
    parts.caption.innerHTML = html || '';
    renderTex(parts.caption);
  }

  function show(el) { el.classList.add('tm-shown'); }
  function land(el) { el.classList.add('tm-landed'); }

  // The tray becomes an algebrakit board (board.js finds it by itself):
  // the step's own board when it has one (a question with two), else the
  // question's.
  function handoff(parts, q, words, shape) {
    caption(parts, words);
    var board = document.createElement('div');
    board.className = 'ak-board';
    board.setAttribute('data-ak-board', JSON.stringify(shape || q.board));
    parts.tray.innerHTML = '';
    parts.tray.appendChild(board);
  }

  // The live algebrakit Board in the tray, once board.js has woken it.
  function boardOf(parts) {
    var el = parts.tray.querySelector('.ak-board');
    return el && el.akBoard ? el.akBoard : null;
  }

  // ---- A question in play ------------------------------------------------------
  // The kinds a script uses, each once, in the order they first appear.
  function kindsUsed(q) {
    var used = [];
    q.script.forEach(function (step) { if (used.indexOf(step.kind) < 0) { used.push(step.kind); } });
    return used;
  }

  // Two columns, made before any step kind builds so labels are placed in
  // their final place: the question (statement, figure) on the left, the
  // board's side (focus toggle, caption, chips, board, hint) on the right.
  // stage.css stacks them in a narrow window and sets them side by side in
  // a wide landscape one.
  function build(root, q, used) {
    root.innerHTML = '';
    root.style.position = 'relative';   // the flying layer is placed against it
    var parts = {};
    parts.stage = make('div', 'tm-stage', root);
    // Flying copies ride on their own layer over the question, outside the
    // two-column grid (stage.css .tm-layer; frame() above).
    parts.layer = make('div', 'tm-layer', root);
    parts.stage.tmLayer = parts.layer;
    // A question with no figure (formulas) stacks even when wide: two
    // columns suit a big diagram beside the board, not words beside it.
    if (used.indexOf('figure') < 0) { parts.stage.classList.add('tm-stack'); }
    parts.left = make('div', 'tm-left', parts.stage);
    parts.right = make('div', 'tm-right', parts.stage);
    parts.statement = make('div', 'tm-statement', parts.left);
    parts.statement.innerHTML = q.statement;
    renderTex(parts.statement);
    parts.focus = make('div', 'tm-focus-toggle', parts.right);
    parts.caption = make('div', 'tm-caption');
    parts.tray = make('div', 'tm-tray');
    parts.hint = make('div', 'tm-hint');
    parts.hint.textContent = HINT;
    used.forEach(function (kind) { if (kinds[kind].build) { kinds[kind].build(parts, q); } });
    parts.right.insertBefore(parts.caption, parts.chipRow || null);
    parts.right.appendChild(parts.tray);
    parts.right.appendChild(parts.hint);
    focusToggle(parts);
    return parts;
  }

  // The focus layer: the board's side alone, full screen, until Done.
  // A tap on its background still steps the question (it stays in the stage).
  var FOCUS_LABEL = '\u2922 Focus board', FOCUS_DONE = '\u2715 Done';
  function focusToggle(parts) {
    parts.focus.textContent = FOCUS_LABEL;
    function flip(event) {
      event.preventDefault();   // no click after the touch, and no step
      event.stopPropagation();
      var on = parts.right.classList.toggle('tm-focus');
      parts.focus.textContent = on ? FOCUS_DONE : FOCUS_LABEL;
      parts.right.scrollTop = 0;
      // The board has a new width and size (stage.css --tm-board): its line,
      // shrunk to fit the column, fits again to the room it has now.
      setTimeout(function () {
        var board = boardOf(parts);
        if (board && board.refit) { board.refit(); }
      }, 0);
    }
    parts.focus.addEventListener('touchend', flip, false);
    parts.focus.addEventListener('click', flip, false);
  }

  function Play(root, q) {
    this.root = root;
    this.q = q;
    this.key = q.id + ':' + (q.equation || q.formula) + ':' + q.statement.length;
    this.used = kindsUsed(q);
    this.parts = build(root, q, this.used);
    this.steps = q.script.map(function (step) {
      return function (parts, quick, done) { kinds[step.kind].play(parts, q, step, quick, done); };
    });
    this.done = 0;
    this.busy = false;
    listen(this);
  }

  Play.prototype.next = function (quick, after) {
    var self = this;
    if (self.busy || self.done >= self.steps.length) { if (after) { after(); } return; }
    self.busy = true;
    self.parts.hint.classList.remove('tm-shown');
    self.used.forEach(function (kind) { if (kinds[kind].clear) { kinds[kind].clear(self.parts); } });
    self.steps[self.done](self.parts, quick, function () {
      self.done += 1;
      self.busy = false;
      // Some steps follow on with no tap: one that waits on the board
      // (solve), and those in AUTO_KINDS, so the board comes straight up.
      // Busy through the pause, so a tap now finishes the pause (rush)
      // instead of starting a second step.
      var coming = self.q.script[self.done];
      if (!quick && coming && followsOn(coming.kind)) {
        self.busy = true;
        later(kinds[coming.kind].auto ? 0 : AUTO_PAUSE_MS, function () {
          self.busy = false;
          self.next(false, after);
        });
        return;
      }
      if (!quick) { self.waitForNext(); }
      if (after) { after(); }
    });
  };

  function followsOn(kind) {
    return !!kinds[kind].auto || AUTO_KINDS.indexOf(kind) >= 0;
  }

  Play.prototype.waitForNext = function () {
    var self = this;
    if (self.done >= self.steps.length) { return; }
    if (TAP_TO_STEP) { self.parts.hint.classList.add('tm-shown'); }
    else { setTimeout(function () { self.next(false); }, AUTO_GAP_MS); }
  };

  // Jump to count steps done with no animation, then wait as usual.
  Play.prototype.jump = function (count) {
    var self = this;
    (function more() {
      if (self.done < count && self.done < self.steps.length) { self.next(true, more); }
      else { self.waitForNext(); }
    })();
  };

  // A tap plays the next step, or finishes the one still playing.
  Play.prototype.tapped = function () {
    if (this.busy) { rush(); return; }
    if (TAP_TO_STEP && this.done > 0) { this.next(false); }
  };

  // A touch that belongs to the board or a chip, not to stepping.
  function owned(el, stage) {
    while (el && el !== stage) {
      if (el.classList && (el.classList.contains('ak-board') || el.classList.contains('tm-chips')
                           || el.classList.contains('tm-focus-toggle'))) { return true; }
      el = el.parentNode;
    }
    return false;
  }

  function listen(play) {
    var stage = play.parts.stage, start = null;
    stage.addEventListener('touchstart', function (event) {
      start = (event.touches.length > 1 || owned(event.target, stage)) ? null
        : {x: event.touches[0].screenX, y: event.touches[0].screenY};
    }, false);
    stage.addEventListener('touchmove', function (event) {
      var touch = event.touches[0];
      if (start && (Math.abs(touch.screenX - start.x) > TAP_SLOP || Math.abs(touch.screenY - start.y) > TAP_SLOP)) {
        start = null;
      }
    }, false);
    stage.addEventListener('touchend', function (event) {
      if (!start) { return; }
      start = null;
      event.preventDefault();  // the shell's fast tap stands aside, and no click follows
      play.tapped();
    }, false);
    stage.addEventListener('click', function (event) {
      if (!owned(event.target, stage)) { play.tapped(); }
    }, false);
  }

  // ---- Finding questions, and keeping them across a rebuild -------------------------------
  function start(root) {
    if (root.getAttribute('data-tm-started')) { return; }
    root.setAttribute('data-tm-started', '1');
    var q;
    try { q = JSON.parse(root.getAttribute('data-tm-question')); } catch (e) {
      root.textContent = 'touchmaths: this question could not be read (' + e.message + ')';
      return;
    }
    var unknown = (q.script || []).filter(function (step) { return !kinds[step.kind]; });
    if (!q.script || unknown.length) {
      root.textContent = 'touchmaths: no step kind ' + (unknown.length ? unknown[0].kind : '(no script)');
      return;
    }
    var play = new Play(root, q);
    plays[play.key] = play;
    if (waiting[play.key]) {
      var count = waiting[play.key];
      delete waiting[play.key];
      play.jump(count);
    } else {
      setTimeout(function () { play.next(false); }, START_MS);
    }
  }

  function restore(saved) {
    if (!saved) { return; }
    for (var key in saved) {
      if (!saved.hasOwnProperty(key) || !saved[key]) { continue; }
      var live = plays[key];
      if (live) {
        var fresh = new Play(live.root, live.q);
        plays[key] = fresh;
        fresh.jump(saved[key]);
      } else {
        waiting[key] = saved[key];
      }
    }
  }

  function keep() {
    var saved = {}, any = false;
    for (var key in plays) {
      if (plays.hasOwnProperty(key) && document.body.contains(plays[key].root)) {
        saved[key] = plays[key].done;
        any = true;
      }
    }
    return any ? saved : null;
  }

  function scan() {
    var found = document.querySelectorAll('[data-tm-question]');
    for (var i = 0; i < found.length; i++) { start(found[i]); }
  }

  function ready(fn) {
    if (document.body) { fn(); } else { document.addEventListener('DOMContentLoaded', fn); }
  }

  // Page-side toggles: an element with data-tm-toggle="<id>" opens and
  // closes the element with that id (the lab's options drawer) without a
  // redraw, so the question in play is left alone.
  function toggles() {
    if (!window.ekTouch) { setTimeout(toggles, 100); return; }
    window.ekTouch.buttons('data-tm-toggle', function (node) {
      var target = document.getElementById(node.getAttribute('data-tm-toggle'));
      if (target) { target.classList.toggle('tm-open'); }
    });
  }

  // ---- Step kinds that need no drawing of their own ----------------------------
  var DROP_MS = 900;         // a part of the question falling onto the board (editable)

  kinds.question = {play: function (parts, q, step, quick, done) { done(); }};

  // The gathered line (gather) becomes the board: it flies onto the board's
  // live equation and grows to its size (arrive).
  kinds.board = {play: function (parts, q, step, quick, done) {
    var line = quick ? null : parts.tray.querySelector('.tm-line');
    arrive(parts, q, step.caption, step.board, line ? lift(parts.stage, line) : null, quick, done);
  }};

  // A tagged part of the statement (data-tm-<from>) flies onto the board's
  // live equation, growing to its size, as the board fades in under it.
  kinds.drop = {play: function (parts, q, step, quick, done) {
    var from = quick ? null : parts.statement.querySelector('[data-tm-' + step.from + ']');
    if (from && from.querySelector('.katex')) { from = from.querySelector('.katex'); }  // the maths, not its box
    arrive(parts, q, step.caption, step.board, from ? lift(parts.stage, from) : null, quick, done);
  }};

  // Wait for the board to be solved (algebrakit's board fires ak-solved on
  // its element), then go on: a question with a second board carries the
  // answer on. Starts by itself after the step before it. Quick (restoring
  // after a rebuild) goes straight on: the next board replaces this one.
  kinds.solve = {auto: true, play: function (parts, q, step, quick, done) {
    if (step.caption) { caption(parts, step.caption); }
    var el = parts.tray.querySelector('.ak-board');
    if (quick || !el) { done(); return; }
    var finished = false;
    function heard() {
      if (finished) { return; }
      finished = true;
      el.removeEventListener('ak-solved', heard);
      done();
    }
    el.addEventListener('ak-solved', heard);
  }};

  // ---- The question as drawn, for a copy (touchmaths/snapshot.py) -------------
  // Where each figure label landed, as a box in drawing units, plus the
  // figure's frame, its width on screen and the label font size (so the
  // copy keeps labels the same size against the shape), and the leader
  // lines of labels placed outside. Sent to Python as tm-snapshot.
  function snapshot() {
    var play = null;
    for (var key in plays) {
      if (plays.hasOwnProperty(key) && document.body.contains(plays[key].root)) { play = plays[key]; }
    }
    var out = {key: play ? play.key : null};
    var parts = play ? play.parts : null;
    if (parts && parts.frame && parts.nameLayer && parts.nameLayer.offsetWidth) {
      var f = parts.frame, layer = parts.nameLayer, box = layer.getBoundingClientRect();
      var units = function (x, y) {
        return [f.minX + (x - box.left) / box.width * f.width, f.minY + (y - box.top) / box.height * f.height];
      };
      out.frame = {minX: f.minX, minY: f.minY, width: f.width, height: f.height};
      out.widthPx = layer.offsetWidth;
      out.labels = [];
      for (var id in parts.labels) {
        if (!parts.labels.hasOwnProperty(id)) { continue; }
        var r = parts.labels[id].getBoundingClientRect();
        if (!r.width) { continue; }
        var a = units(r.left, r.top), b = units(r.right, r.bottom);
        out.labels.push({id: id, box: [a[0], a[1], b[0], b[1]]});
        var piece = parts.labels[id].querySelector('.tm-piece');
        if (piece && !out.fontPx) { out.fontPx = parseFloat(window.getComputedStyle(piece).fontSize); }
      }
      out.leaders = [];
      for (var lid in parts.leaders || {}) {
        if (!parts.leaders.hasOwnProperty(lid)) { continue; }
        var line = parts.leaders[lid].querySelector('line');
        if (line) {
          out.leaders.push({id: lid, line: ['x1', 'y1', 'x2', 'y2'].map(function (name) {
            return parseFloat(line.getAttribute(name));
          })});
        }
      }
    }
    if (window.ekSend) { window.ekSend('tm-snapshot', out); }
    return out;
  }

  window.TouchStage = {
    snapshot: snapshot,
    step: function (kind, def) { kinds[kind] = def; },
    kit: {make: make, svg: svg, tex: tex, renderTex: renderTex, piece: piece, later: later,
          tween: tween, overlaps: overlaps, fly: fly, caption: caption, show: show, land: land,
          handoff: handoff, boardOf: boardOf}
  };

  // Step kind scripts load just after this one: start once they have registered.
  ready(function () {
    setTimeout(function () {
      window.ekKeepers = window.ekKeepers || {};
      window.ekKeepers.touchmaths = {keep: keep, restore: restore};
      scan();
      toggles();
      new MutationObserver(scan).observe(document.body, {childList: true, subtree: true});
    }, 0);
  });
})();
