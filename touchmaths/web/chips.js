/* touchmaths chips: numbers to drag onto the board.
   Role: present · Part of: touchmaths/board
   Takes: q.chips from a question ([{letter, n, d, tex}]). Registers the
   'chips' step kind with TouchStage (stage.js): it brings the chips out of
   the question, after the board is up.

   A chip is a number for a letter (t = 5), in that letter's colour
   (q.colours: the same colour as in the question and on the board).
   While it is dragged over the board, every t there glows. Let go over
   the board and it flies onto the t and shrinks into it; the board then
   plays algebrakit's substitute move, showing the working with the 5
   still in t's colour (2 x 5) before it settles to 10 in number colour.
   A drop where the letter is gone snaps back with the board's reason.
   Chips follow the board's equation: a chip whose letter has gone fades
   out, and Undo or Restart on the board brings it back.

   This is touchmaths' first rule for one piece dropped on another; more
   join here as kits arrive (numberkit).

   The drag is editorkit's window.ekTouch: chips are handles (data-h), and
   their move is the finger's movement in CSS pixels, so zoom is safe. */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var BRING_MS = 700;        // a chip flying out of the question
  var BRING_GAP_MS = 220;    // between chips
  var SNAP_MS = 240;         // a refused chip returning home
  var SETTLE_MS = 420;       // a dropped chip flying onto its letter and shrinking into it
  var REACH = 28;            // CSS px round the board's line that still counts as on it

  var kit = window.TouchStage.kit;

  // ---- The letters still on the board -------------------------------------------
  function addLetters(l, found) {
    for (var name in l) { if (l.hasOwnProperty(name) && l[name]) { found[name] = true; } }
  }

  function walk(item, found) {
    if (item.kind === 'group') {
      addLetters(item.k.l, found);
      item.terms.forEach(function (t) { walk(t, found); });
      (item.under || []).forEach(function (t) { walk(t, found); });
    } else if (item.kind === 'product') {
      item.factors.forEach(function (f) { walk(f, found); });
    } else {
      addLetters(item.l, found);
    }
  }

  function lettersOn(eq) {
    var found = {};
    eq.left.concat(eq.right || []).forEach(function (item) { walk(item, found); });
    return found;
  }

  // ---- Building and bringing ------------------------------------------------------
  function build(parts, q) {
    var colours = q.colours || {};
    parts.chipRow = kit.make('div', 'tm-chips', parts.right || parts.stage);
    parts.chips = q.chips.map(function (chip, index) {
      var el = kit.make('span', 'tm-chip', parts.chipRow);
      var colour = colours[chip.letter];
      el.setAttribute('data-h', String(index));
      if (colour) { el.style.borderColor = colour; }
      kit.tex(el, (colour ? '\\textcolor{' + colour + '}{' + chip.letter + '}' : chip.letter) + ' = ' + chip.tex);
      return {chip: chip, el: el, used: false, dx: 0, dy: 0};
    });
  }

  // Each chip flies out of its number in the question to its place. With
  // two boards, a chips step brings only its board's chips (chip.board 1 or
  // 2, matching the step's of) and puts the earlier board's away.
  function bring(parts, q, step, quick, done) {
    var mine = parts.chips.filter(function (item) {
      var keep = !step.of || !item.chip.board || item.chip.board === step.of;
      item.el.style.display = keep ? '' : 'none';
      return keep;
    });
    var index = 0;
    (function one() {
      if (index >= mine.length) { attach(parts); done(); return; }
      var item = mine[index++];
      // Its number in the question, or the figure label it belongs to
      // (by key when two labels share a letter).
      var from = parts.stage.querySelector('[data-tm-chip="' + (item.chip.key || item.chip.letter) + '"]');
      if (from && !quick) { kit.fly(parts.stage, from, item.el, BRING_MS); }
      kit.later(from ? BRING_MS : 0, function () {
        kit.land(item.el);
        kit.later(BRING_GAP_MS, one, quick);
      }, quick);
    })();
  }

  // ---- Dragging ---------------------------------------------------------------
  function attach(parts) {
    if (parts.chipsAttached) { return; }
    if (!window.ekTouch) { setTimeout(function () { attach(parts); }, 100); return; }
    parts.chipsAttached = true;
    window.ekTouch.surface(parts.chipRow, {
      grab: function (id) {
        var item = parts.chips[+id];
        if (!item || item.used || !kit.boardOf(parts)) { return false; }
        item.el.style.transition = 'none';
        item.el.classList.add('tm-lifted');
        return true;
      },
      move: function (id, dx, dy) {
        var item = parts.chips[+id];
        item.dx = dx;
        item.dy = dy;
        item.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        item.el.style.webkitTransform = item.el.style.transform;
        var over = onBoard(parts, item);
        parts.tray.classList.toggle('tm-target', over);
        glow(parts, item.chip.letter, over);
      },
      drop: function (id) { dropped(parts, parts.chips[+id]); },
      handleTapped: function () {}
    });
    watch(parts);
  }

  // Is the middle of the chip over the board's line (with some reach)?
  function onBoard(parts, item) {
    var board = parts.tray.querySelector('.ak-live');
    if (!board) { return false; }
    var r = board.getBoundingClientRect(), c = item.el.getBoundingClientRect();
    var reach = REACH * (window.ekTouch ? window.ekTouch.measure(board).rect : 1);
    var x = (c.left + c.right) / 2, y = (c.top + c.bottom) / 2;
    return x > r.left - reach && x < r.right + reach && y > r.top - reach && y < r.bottom + reach;
  }

  // Where the letter sits on the board's line (its first appearance).
  function letterSpot(parts, letter) {
    return parts.tray.querySelector('.ak-live [data-v="' + letter + '"]');
  }

  function glow(parts, letter, on) {
    var spots = parts.tray.querySelectorAll('.ak-live [data-v]');
    for (var i = 0; i < spots.length; i++) {
      spots[i].classList.toggle('tm-glow', on && spots[i].getAttribute('data-v') === letter);
    }
  }

  function home(item, animate) {
    item.el.classList.remove('tm-lifted');
    item.el.style.transition = animate ? 'transform ' + SNAP_MS + 'ms ease-out' : 'none';
    item.el.style.webkitTransition = animate ? '-webkit-transform ' + SNAP_MS + 'ms ease-out' : 'none';
    item.el.style.transform = '';
    item.el.style.webkitTransform = '';
    item.el.style.opacity = '';
    item.dx = item.dy = 0;
  }

  // The chip flies from where the finger left it onto its letter, shrinking
  // to the letter's size and fading as it lands, then done().
  function settle(item, spot, done) {
    var c = item.el.getBoundingClientRect(), s = spot.getBoundingClientRect();
    var rect = window.ekTouch ? window.ekTouch.measure(item.el).rect : 1;
    var x = item.dx + ((s.left + s.right) - (c.left + c.right)) / 2 / rect;
    var y = item.dy + ((s.top + s.bottom) - (c.top + c.bottom)) / 2 / rect;
    var size = Math.max(0.3, Math.min(1, (s.bottom - s.top) / ((c.bottom - c.top) || 1)));
    var move = 'translate(' + x + 'px,' + y + 'px) scale(' + size + ')';
    item.el.style.transition = 'transform ' + SETTLE_MS + 'ms ease-in, opacity ' + SETTLE_MS + 'ms ease-in';
    item.el.style.webkitTransition = '-webkit-transform ' + SETTLE_MS + 'ms ease-in, opacity ' + SETTLE_MS + 'ms ease-in';
    item.el.style.transform = move;
    item.el.style.webkitTransform = move;
    item.el.style.opacity = '0';
    setTimeout(done, SETTLE_MS);
  }

  function substitution(item) {
    return {kind: 'substitute', args: [item.chip.letter, {n: item.chip.n, d: item.chip.d}]};
  }

  function dropped(parts, item) {
    parts.tray.classList.remove('tm-target');
    glow(parts, item.chip.letter, false);
    var board = kit.boardOf(parts);
    var over = board && onBoard(parts, item);
    var spot = over ? letterSpot(parts, item.chip.letter) : null;
    if (!spot) {
      if (over) { board.play(substitution(item)); }   // refused: the board says why
      home(item, true);
      refresh(parts);
      return;
    }
    item.used = true;   // no second grab while it flies
    settle(item, spot, function () {
      board.play(substitution(item));
      home(item, false);
      refresh(parts);
    });
  }

  // ---- Following the board -------------------------------------------------------
  function refresh(parts) {
    var board = kit.boardOf(parts);
    if (!board || !board.eq) { return; }
    var letters = lettersOn(board.eq);
    var held = board.eq.values || {};   // a letter held as 7^2 has had its number
    parts.chips.forEach(function (item) {
      item.used = !letters[item.chip.letter] || !!held[item.chip.letter];
      item.el.classList.toggle('tm-used', item.used);
    });
  }

  function watch(parts) {
    refresh(parts);
    new MutationObserver(function () { refresh(parts); })
      .observe(parts.tray, {childList: true, subtree: true});
  }

  window.TouchStage.step('chips', {build: build, play: function (parts, q, step, quick, done) {
    bring(parts, q, step, quick, done);
  }});
})();
