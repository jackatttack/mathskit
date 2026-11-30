/* touchmaths chooser: toggles picked on the page and reported to Python.
   Role: present · Part of: touchmaths/lab
   Pills with data-tm-pick="<key>" toggle on and off (class tm-on) where
   they are, with no redraw, so the page keeps its scroll. A button with
   data-tm-pick-all="<group>" and data-tm-value="on" or "off" sets every
   pill whose data-tm-group matches. At least one pill always stays on.
   After each change the page sends ekSend('tm-picks', {keys: [...]}) with
   every key that is on, and each [data-tm-count] shows how many. */
(function () {
  'use strict';

  function pills() { return Array.prototype.slice.call(document.querySelectorAll('[data-tm-pick]')); }

  function chosen() { return pills().filter(function (pill) { return pill.classList.contains('tm-on'); }); }

  function report() {
    var keys = chosen().map(function (pill) { return pill.getAttribute('data-tm-pick'); });
    var counts = document.querySelectorAll('[data-tm-count]');
    for (var i = 0; i < counts.length; i++) { counts[i].textContent = String(keys.length); }
    if (window.ekSend) { window.ekSend('tm-picks', {keys: keys}); }
  }

  function attach() {
    if (!window.ekTouch) { setTimeout(attach, 100); return; }
    window.ekTouch.buttons('data-tm-pick', function (pill) {
      if (pill.classList.contains('tm-on') && chosen().length <= 1) { return; }   // keep one
      pill.classList.toggle('tm-on');
      report();
    });
    window.ekTouch.buttons('data-tm-pick-all', function (button) {
      var group = button.getAttribute('data-tm-pick-all');
      var on = button.getAttribute('data-tm-value') === 'on';
      var mine = pills().filter(function (pill) { return pill.getAttribute('data-tm-group') === group; });
      mine.forEach(function (pill) { pill.classList.toggle('tm-on', on); });
      if (!chosen().length && mine.length) { mine[0].classList.add('tm-on'); }
      report();
    });
  }

  if (document.body) { attach(); } else { document.addEventListener('DOMContentLoaded', attach); }
})();
