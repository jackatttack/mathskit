/* touchmaths sequence steps: the hops between terms, and saying a result.
   Role: present · Part of: touchmaths/sequence
   Takes: a question with sequence (touchmaths/sequences.py) whose statement
   holds the terms as .tm-seq cells (data-tm-term). Registers two step kinds
   with TouchStage (stage.js):

     hops   {label, chip, caption}: a hop arcs over each pair of terms in
            turn, each labelled with the difference (+3); the first label
            carries data-tm-chip (chip), so d's chip flies from it. Then the
            formula in the statement (data-tm-formula, tm-later) shows.
     say    {caption, show}: after a board is solved, the caption says what
            it means (the nth term is 3n + 2) and the statement's
            data-tm-<show> part shows. Follows on by itself.

   Hops are placed from the cells' rects inside .tm-seq, divided by its
   scale (rect width over offsetWidth), so pinch zoom is safe. */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var HOP_MS = 420;          // between hops appearing
  var SETTLE_MS = 500;       // after the last hop, before the formula shows
  var SAY_MS = 700;          // a said result showing, before the next step may follow

  var T = window.TouchStage;
  var kit = T.kit;

  function hops(parts, q, step, quick, done) {
    var row = parts.statement.querySelector('.tm-seq');
    var terms = row ? row.querySelectorAll('[data-tm-term]') : [];
    kit.caption(parts, step.caption);
    (parts.hops || []).forEach(function (old) { if (old.parentNode) { old.parentNode.removeChild(old); } });
    parts.hops = [];
    if (!row || terms.length < 2) { finish(); return; }
    var box = row.getBoundingClientRect();
    var scale = row.offsetWidth ? box.width / row.offsetWidth : 1;
    var index = 0;
    (function one() {
      if (index >= terms.length - 1) { kit.later(SETTLE_MS, finish, quick); return; }
      var a = terms[index].getBoundingClientRect(), b = terms[index + 1].getBoundingClientRect();
      var from = ((a.left + a.right) / 2 - box.left) / scale, to = ((b.left + b.right) / 2 - box.left) / scale;
      var hop = kit.make('span', 'tm-hop', row);
      hop.style.left = from + 'px';
      hop.style.width = (to - from) + 'px';
      hop.style.top = ((a.top - box.top) / scale - 4) + 'px';
      var label = kit.make('span', 'tm-hop-label', hop);
      label.textContent = step.label;
      if (index === 0 && step.chip) { label.setAttribute('data-tm-chip', step.chip); }
      parts.hops.push(hop);
      index += 1;
      kit.later(20, function () { kit.show(hop); }, quick);
      kit.later(HOP_MS, one, quick);
    })();

    function finish() {
      var formula = parts.statement.querySelector('[data-tm-formula]');
      if (formula) { kit.show(formula); }
      done();
    }
  }

  function say(parts, q, step, quick, done) {
    kit.caption(parts, step.caption);
    var shown = step.show ? parts.statement.querySelector('[data-tm-' + step.show + ']') : null;
    if (shown) { kit.show(shown); }
    kit.later(SAY_MS, done, quick);
  }

  T.step('hops', {play: hops});
  T.step('say', {auto: true, play: say});
})();
