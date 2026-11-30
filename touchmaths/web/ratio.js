/* touchmaths ratio step: SOH CAH TOA picks the trig ratio.
   Role: present · Part of: touchmaths/figure
   Takes: a step {kind: 'ratio', use: 'SOH', sides: ['H', 'O'], caption}
   (touchmaths/trig.py makes it). Registers the step kind 'ratio'.

   SOH CAH TOA appears in the tray. The two sides in play (the one known,
   the one wanted) light up in their tones wherever they appear; the
   words without both fade and the one with both grows. Then the formula
   in the statement (data-tm-formula, hidden until now: tm-later) shows,
   ready for the drop step to carry it onto the board. */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var APPEAR_MS = 500;       // SOH CAH TOA showing, before the sides light
  var LIGHT_MS = 700;        // the sides lit, before the words are judged
  var CHOOSE_MS = 600;       // the word chosen, before the formula shows

  var WORDS = ['SOH', 'CAH', 'TOA'];
  var TONES = {O: 1, A: 2, H: 3};

  var T = window.TouchStage;
  var kit = T.kit;

  function play(parts, q, step, quick, done) {
    var row = kit.make('div', 'tm-ratios', parts.tray);
    var words = WORDS.map(function (word) {
      var box = kit.make('span', 'tm-ratio', row);
      var letters = word.split('').map(function (character, index) {
        var el = kit.make('span', index ? 'tm-ratio-side' : 'tm-ratio-name', box);
        el.textContent = character;
        if (index && TONES[character]) { el.setAttribute('data-tone', TONES[character]); }
        return el;
      });
      return {word: word, box: box, letters: letters};
    });
    kit.show(row);
    kit.later(APPEAR_MS, function () {
      kit.caption(parts, step.caption);
      words.forEach(function (entry) {
        entry.letters.forEach(function (el) {
          if (step.sides.indexOf(el.textContent) >= 0 && el.hasAttribute('data-tone')) {
            el.classList.add('tm-tone-' + el.getAttribute('data-tone'));
          }
        });
      });
      kit.later(LIGHT_MS, function () {
        words.forEach(function (entry) {
          entry.box.classList.add(entry.word === step.use ? 'tm-chosen' : 'tm-faded');
        });
        kit.later(CHOOSE_MS, function () {
          var formula = parts.statement.querySelector('[data-tm-formula]');
          if (formula) { kit.show(formula); }
          done();
        }, quick);
      }, quick);
    }, quick);
  }

  T.step('ratio', {play: play});
})();
