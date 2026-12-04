/* touchmaths ask step: The teacher puts a question to the student and taps the
   answer they give.
   Role: present · Part of: touchmaths/stage
   Takes: a step {kind: 'ask', prompt, options: [{id, text, why}], answer,
   reveal (optional), show (optional: a data-tm-<show> part of the
   statement, hidden with tm-later until the answer; touchmaths/teach.py)}
   (contracts.py). Registers the step kind 'ask'.

   The prompt shows as the caption and the options as buttons in the tray.
   A wrong tap shakes that option and its why (a teaching line) becomes
   the caption; the teacher can try again. The right tap marks it green and the
   reveal shows. Forward with no tap reveals the answer. The asking itself
   is TouchStage.kit.ask, so other steps (ratio, figure) can ask with
   their own pieces as the options. */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var RIGHT_MS = 700;        // the right answer marked, before the step ends

  var T = window.TouchStage;
  var kit = T.kit;

  function play(parts, q, step, quick, done) {
    kit.caption(parts, step.prompt);
    var row = kit.make('div', 'tm-asks', parts.tray);
    var options = step.options.map(function (option) {
      var el = kit.make('span', 'tm-ask-option', row);
      el.innerHTML = option.text;
      kit.renderTex(el);
      return {el: el, id: option.id, why: option.why};
    });
    kit.show(row);
    kit.ask(parts, options, step.answer, function () {
      if (step.reveal) { kit.caption(parts, step.reveal); }
      // The part of the question it was hiding (the formula) shows now.
      var shown = step.show && parts.statement.querySelector('[data-tm-' + step.show + ']');
      if (shown) { kit.show(shown); }
      kit.later(RIGHT_MS, done, quick);
    }, quick);
  }

  // The options go before the next step plays.
  function clear(parts) {
    var rows = parts.tray.querySelectorAll('.tm-asks');
    for (var i = 0; i < rows.length; i++) { rows[i].parentNode.removeChild(rows[i]); }
  }

  T.step('ask', {play: play, clear: clear});
})();
