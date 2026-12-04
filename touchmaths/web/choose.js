/* touchmaths chooser: the pool of levels, and one question straight away.
   Role: present · Part of: touchmaths/lab
   Pills with data-tm-pick="<key>" toggle on and off (class tm-on) where
   they are, with no redraw, so the page keeps its scroll. A button with
   data-tm-pick-all="<group>" and data-tm-value="on" or "off" sets every
   pill whose data-tm-group matches; the group "*" is every pill (Clear).
   The pool may be empty for a moment, while a fresh one is picked: Python
   keeps drawing from the last pool until a level is on again.
   After each change the page sends ekSend('tm-picks', {keys: [...]}) with
   every key that is on, and each [data-tm-count] shows how many.

   Holding a pill (HOLD_MS, 2026-12-04) does not toggle it: it sends
   ekSend('tm-grab', {key}) and Python plays one question of that level on
   the Lesson page. Pills have their own touch handling for that, in
   ekTouch.buttons' way: act on finger-up, a drift past SLOP is a scroll,
   and the browser's click is the fallback, guarded for CLICK_GUARD ms.

   Tapping a set's name (data-tm-fold="<set>") folds its levels away, or
   opens them again (2026-12-04: easier to flick through many sets).
   A folded set still shows how many of its levels are on (data-tm-set-count).
   The page sends ekSend('tm-folds', {sets: [...]}) so the lab keeps them. */
(function () {
  'use strict';

  // ---- Settings (editable) ---------------------------------------------------
  var HOLD_MS = 450;          // how long a press is before it is a hold
  var SLOP = 10;              // px a press may drift before it is a scroll
  var CLICK_GUARD = 700;      // ms after a touch during which a click is ignored
  var FLASH_MS = 600;         // how long a held pill shows it was held

  function pills() { return Array.prototype.slice.call(document.querySelectorAll('[data-tm-pick]')); }

  function chosen() { return pills().filter(function (pill) { return pill.classList.contains('tm-on'); }); }

  function report() {
    var keys = chosen().map(function (pill) { return pill.getAttribute('data-tm-pick'); });
    var counts = document.querySelectorAll('[data-tm-count]');
    for (var i = 0; i < counts.length; i++) { counts[i].textContent = String(keys.length); }
    var perSet = document.querySelectorAll('[data-tm-set-count]');
    for (var j = 0; j < perSet.length; j++) {
      var group = perSet[j].getAttribute('data-tm-set-count');
      var on = chosen().filter(function (pill) { return pill.getAttribute('data-tm-group') === group; }).length;
      perSet[j].textContent = on ? on + ' on' : '';
    }
    if (window.ekSend) { window.ekSend('tm-picks', {keys: keys}); }
  }

  function toggle(pill) {
    pill.classList.toggle('tm-on');
    report();
  }

  function grab(pill) {
    pill.classList.add('tm-grabbed');
    setTimeout(function () { pill.classList.remove('tm-grabbed'); }, FLASH_MS);
    if (window.ekSend) { window.ekSend('tm-grab', {key: pill.getAttribute('data-tm-pick')}); }
  }

  function pillOf(node) {
    for (; node && node.nodeType === 1; node = node.parentNode) {
      if (node.hasAttribute('data-tm-pick')) { return node; }
    }
    return null;
  }

  // A tap toggles; a hold grabs one question.
  function attachPills() {
    var pressed = null, lastPress = 0;
    function cancel() {
      if (pressed) { clearTimeout(pressed.timer); }
      pressed = null;
    }
    document.addEventListener('touchstart', function (event) {
      cancel();
      var pill = pillOf(event.target);
      if (!pill || event.touches.length !== 1) { return; }
      var now = {pill: pill, x: event.touches[0].clientX, y: event.touches[0].clientY, held: false};
      now.timer = setTimeout(function () { now.held = true; grab(pill); }, HOLD_MS);
      pressed = now;
    }, true);
    document.addEventListener('touchmove', function (event) {
      var finger = event.touches[0];
      if (pressed && finger && (Math.abs(finger.clientX - pressed.x) > SLOP || Math.abs(finger.clientY - pressed.y) > SLOP)) {
        cancel();
      }
    }, true);
    document.addEventListener('touchend', function (event) {
      if (!pressed) { return; }
      var was = pressed;
      cancel();
      event.preventDefault();       // the shell's fast tap stands aside
      lastPress = Date.now();
      if (!was.held) { toggle(was.pill); }
    }, true);
    document.addEventListener('touchcancel', cancel, true);
    document.addEventListener('click', function (event) {
      var pill = pillOf(event.target);
      if (!pill || Date.now() - lastPress < CLICK_GUARD) { return; }
      toggle(pill);
    }, true);
  }

  function attach() {
    if (!window.ekTouch) { setTimeout(attach, 100); return; }
    attachPills();
    window.ekTouch.buttons('data-tm-fold', function (name) {
      var block = name.parentNode;
      while (block && !(block.classList && block.classList.contains('tm-set'))) { block = block.parentNode; }
      if (!block) { return; }
      block.classList.toggle('tm-folded');
      var folded = Array.prototype.slice.call(document.querySelectorAll('.tm-set.tm-folded [data-tm-fold]'))
        .map(function (el) { return el.getAttribute('data-tm-fold'); });
      if (window.ekSend) { window.ekSend('tm-folds', {sets: folded}); }
    });
    window.ekTouch.buttons('data-tm-pick-all', function (button) {
      var group = button.getAttribute('data-tm-pick-all');
      var on = button.getAttribute('data-tm-value') === 'on';
      pills().forEach(function (pill) {
        if (group === '*' || pill.getAttribute('data-tm-group') === group) { pill.classList.toggle('tm-on', on); }
      });
      report();
    });
  }

  if (document.body) { attach(); } else { document.addEventListener('DOMContentLoaded', attach); }
})();
