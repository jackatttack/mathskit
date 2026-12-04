/* touchmaths ratio step: SOH CAH TOA, and the ratio that holds both sides.
   Role: present · Part of: touchmaths/figure
   Takes: a step {kind: 'ratio', use: 'SOH', sides: ['H', 'O'], caption}
   (touchmaths/trig.py makes it), and when the teacher asks it: ask: true, prompt
   (the question) and why ({word: the teaching line when it is picked
   wrongly}). Registers the step kind 'ratio'.

   SOH CAH TOA appears in the tray and the two sides in play (the one
   known, the one wanted) light up in their tones wherever they appear.
   Asked: the prompt shows and the teacher taps the word the student says (a
   wrong one shakes and says why; Forward reveals it; kit.ask). Not asked:
   the word with both is picked by itself. Either way the others fade, the
   chosen one grows, the caption says why, and the formula in the statement
   (data-tm-formula, hidden until now: tm-later) shows, ready for the drop
   step to carry it onto the board. */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var APPEAR_MS = 500;       // SOH CAH TOA showing, before the sides light
  var LIGHT_MS = 700;        // the sides lit, before the words are judged (not asked)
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

    // The word with both sides is chosen: the others fade, the formula shows.
    function choose() {
      if (step.ask) { kit.caption(parts, step.caption); }
      words.forEach(function (entry) {
        entry.box.classList.add(entry.word === step.use ? 'tm-chosen' : 'tm-faded');
      });
      kit.later(CHOOSE_MS, function () {
        var formula = parts.statement.querySelector('[data-tm-formula]');
        if (formula) { kit.show(formula); }
        done();
      }, quick);
    }

    kit.later(APPEAR_MS, function () {
      kit.caption(parts, step.ask ? step.prompt : step.caption);
      words.forEach(function (entry) {
        entry.letters.forEach(function (el) {
          if (step.sides.indexOf(el.textContent) >= 0 && el.hasAttribute('data-tone')) {
            el.classList.add('tm-tone-' + el.getAttribute('data-tone'));
          }
        });
      });
      if (step.ask) {
        var why = step.why || {};
        kit.ask(parts, words.map(function (entry) {
          return {el: entry.box, id: entry.word, why: why[entry.word]};
        }), step.use, choose, quick);
      } else {
        kit.later(LIGHT_MS, choose, quick);
      }
    }, quick);
  }

  T.step('ratio', {play: play});
})();
