/* Shared board primitives for touch-maths kits (algebrakit, numberkit, probabilitykit).
   Role: present, gather · Part of: algebrakit/board

   Exposes window.BoardCore:
     render(el, tex, smallest)          draw KaTeX in displayMode and shrink to fit
     fit(el, smallest)                  refit an already-rendered .katex line
     pageZoom(el), measure(el)          read CSS zoom and rect scale (UIWebView-safe)
     rectsOf(root, attr)                map data-<attr> elements to stage-local CSS px rects
     rectIn(root, el)                   one element's stage-local CSS px rect
     closest(el, attr)                  walk up the DOM for an attribute
     anchor(touch, target)              UIWebView touch offset anchor
     at(t, touch)                       finger position in rect units
     ghost(layer, from, into, ms, cls)  fly a fading clone from one rect to another
     Stepper                            skippable animation pauses (wait / skip)
     Notes(el, noteMs)                  refusal, status and solved banner (say / sayTex / hush)
     drawTrail(trail, ahead, h, a, tex) working tape above and dimmed redo steps below
     stepBack / stepForward             pure undo/redo transitions on history/ahead lists
     emitSolved(el, detail, bubbles)    dispatch tm-solved (and legacy ak-solved)

   Holds no maths rules: each kit owns its own engine and touch grammar. */
(function (root) {
  'use strict';

  var DEFAULT_SMALLEST = 0.55;
  var DEFAULT_FLY_MS = 380;
  var DEFAULT_NOTE_MS = 2600;

  // ---- KaTeX render and fit --------------------------------------------------

  function fit(el, smallest) {
    var maths = el.querySelector('.katex');
    if (!maths) { return; }
    maths.style.fontSize = '';
    var room = el.clientWidth - 8, wanted = maths.scrollWidth;
    if (wanted > room && room > 0) {
      var size = parseFloat(window.getComputedStyle(maths).fontSize);
      var floor = smallest === undefined ? DEFAULT_SMALLEST : smallest;
      maths.style.fontSize = (size * Math.max(floor, room / wanted)) + 'px';
    }
  }

  function render(el, tex, smallest) {
    window.katex.render(tex, el, {displayMode: true, trust: true, strict: false,
                                  throwOnError: false});
    fit(el, smallest);
  }

  // ---- Page zoom and stage rects ---------------------------------------------
  //
  // editorkit's pinch zoom is CSS zoom on the page (pinch='reflow'). Three
  // measures then differ: a touch's clientX/Y (screen points), the rects
  // getBoundingClientRect gives (old WebKit may or may not apply zoom to
  // them), and CSS pixels used for style.left and translate. measure() reads
  // both ratios from the page; at zoom 1 both are 1.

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

  function rectIn(rootEl, el) {
    var base = rootEl.getBoundingClientRect(), scale = measure(rootEl).rect;
    var r = el.getBoundingClientRect();
    return {left: (r.left - base.left) / scale, top: (r.top - base.top) / scale,
            width: r.width / scale, height: r.height / scale, html: el.outerHTML};
  }

  function rectsOf(rootEl, attr) {
    var out = {};
    var base = rootEl.getBoundingClientRect();
    var scale = measure(rootEl).rect;
    var els = rootEl.querySelectorAll('[data-' + attr + ']');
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

  // ---- Touch helpers ---------------------------------------------------------

  function closest(el, attr) {
    while (el && el.getAttribute) {
      if (el.hasAttribute(attr)) { return el; }
      el = el.parentNode;
    }
    return null;
  }

  // Anchor each touch where it went down so old UIWebView clientX/Y offsets
  // stay aligned with getBoundingClientRect().
  function anchor(touch, target) {
    var r = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
    if (!r || !r.width) { return [0, 0]; }
    var x = touch.clientX, y = touch.clientY, slack = 4;
    if (x >= r.left - slack && x <= r.right + slack && y >= r.top - slack && y <= r.bottom + slack) {
      return [0, 0];
    }
    return [r.left + r.width / 2 - x, r.top + r.height / 2 - y];
  }

  function at(t, touch) {
    var k = t.measure.rect / t.measure.zoom;
    return [t.x + t.offset[0] + (touch.clientX - t.x) * k,
            t.y + t.offset[1] + (touch.clientY - t.y) * k];
  }

  // ---- FLIP ghost flyer ------------------------------------------------------

  function ghost(layer, from, into, ms, cls) {
    ms = ms || DEFAULT_FLY_MS;
    var g = document.createElement('div');
    g.className = cls || 'ak-ghost katex';
    g.innerHTML = from.html;
    g.style.left = from.left + 'px';
    g.style.top = from.top + 'px';
    layer.appendChild(g);
    g.getBoundingClientRect();
    g.style.transition = 'transform ' + ms + 'ms cubic-bezier(.2,.8,.2,1), opacity ' +
                         ms + 'ms ease-in';
    if (into) {
      g.style.transform = 'translate(' + (into.left - from.left) + 'px,' +
                          (into.top - from.top) + 'px) scale(0.6)';
    }
    g.style.opacity = '0';
    setTimeout(function () { if (g.parentNode) { g.parentNode.removeChild(g); } }, ms + 50);
  }

  // ---- Skippable working pauses ----------------------------------------------
  //
  // While working shows (simplifying, expanding, evaluating a power), each
  // pause is held here so a tap on the board jumps straight to the result.

  function Stepper() {
    this.pending = null;
  }

  Stepper.prototype.wait = function (ms, fn) {
    var self = this;
    var entry = {fn: fn};
    entry.timer = setTimeout(function () {
      if (self.pending === entry) { self.pending = null; }
      fn();
    }, ms);
    this.pending = entry;
  };

  Stepper.prototype.skip = function () {
    for (var guard = 0; this.pending && guard < 10; guard++) {
      var entry = this.pending;
      this.pending = null;
      clearTimeout(entry.timer);
      entry.fn();
    }
  };

  // ---- Refusal / status / solved banner --------------------------------------

  function Notes(el, noteMs) {
    this.el = el;
    this.noteMs = noteMs || DEFAULT_NOTE_MS;
    this.timer = null;
  }

  Notes.prototype.say = function (text, stay) {
    var el = this.el;
    el.textContent = text;
    el.classList.add('ak-note-on');
    clearTimeout(this.timer);
    if (!stay) {
      this.timer = setTimeout(function () { el.classList.remove('ak-note-on'); }, this.noteMs);
    }
  };

  Notes.prototype.sayTex = function (tex, paintFn) {
    if (!window.katex) { return false; }
    var holder = document.createElement('span');
    try {
      window.katex.render(tex, holder, {throwOnError: false, trust: true, strict: false});
    } catch (error) {
      return false;
    }
    if (paintFn) { paintFn(holder); }
    clearTimeout(this.timer);
    this.el.innerHTML = '';
    this.el.appendChild(holder);
    this.el.classList.add('ak-note-on');
    return true;
  };

  Notes.prototype.hush = function () {
    clearTimeout(this.timer);
    this.el.classList.remove('ak-note-on');
  };

  // ---- Working tape and undo/redo history ------------------------------------
  //
  // Each history entry is {state, label} (or {eq, label} for algebrakit).
  // drawTrail renders earlier steps above the live line (tap \u21ba to go back)
  // and dimmed redo steps below (tap \u21bb to go forward).

  function entryValue(entry, key) {
    return key ? entry[key] : (entry.state !== undefined ? entry.state : entry.eq);
  }

  function drawTrail(trailEl, aheadEl, history, ahead, texOf, key) {
    var html = '';
    for (var i = 0; i < history.length; i++) {
      html += '<div class="ak-line"><span class="ak-line-tex" data-ak-line="' + i + '"></span>' +
              '<span class="ak-line-op">' + history[i].label + '</span>' +
              '<span class="ak-line-go" data-ak-step="' + i + '">\u21ba</span></div>';
    }
    trailEl.innerHTML = html;
    var spans = trailEl.querySelectorAll('[data-ak-line]');
    for (var j = 0; j < spans.length; j++) {
      window.katex.render(texOf(entryValue(history[j], key)), spans[j],
                          {displayMode: false, trust: true, strict: false, throwOnError: false});
    }
    var later = '';
    for (var a = 0; a < ahead.length; a++) {
      later += '<div class="ak-line ak-line-ahead">' +
               '<span class="ak-line-op">' + ahead[a].label + '</span>' +
               '<span class="ak-line-tex" data-ak-ahead="' + a + '"></span>' +
               '<span class="ak-line-go" data-ak-forward="' + a + '">\u21bb</span></div>';
    }
    aheadEl.innerHTML = later;
    var next = aheadEl.querySelectorAll('[data-ak-ahead]');
    for (var b = 0; b < next.length; b++) {
      window.katex.render(texOf(entryValue(ahead[b], key)), next[b],
                          {displayMode: false, trust: true, strict: false, throwOnError: false});
    }
  }

  function stepBack(history, ahead, current, index, key) {
    var k = key || 'state';
    var steps = history.slice(index);
    var waiting = [];
    for (var i = 0; i < steps.length; i++) {
      var entry = {label: steps[i].label};
      entry[k] = i + 1 < steps.length ? steps[i + 1][k] : current;
      waiting.push(entry);
    }
    return {
      current: history[index][k],
      history: history.slice(0, index),
      ahead: waiting.concat(ahead)
    };
  }

  function stepForward(history, ahead, current, index, key) {
    var k = key || 'state';
    var nextHistory = history.slice();
    var nextAhead = ahead.slice();
    var cur = current;
    for (var i = 0; i <= index; i++) {
      var step = nextAhead.shift();
      var entry = {label: step.label};
      entry[k] = cur;
      nextHistory.push(entry);
      cur = step[k];
    }
    return {current: cur, history: nextHistory, ahead: nextAhead};
  }

  // ---- Kit contract events ---------------------------------------------------

  function emitSolved(el, detail, bubbles) {
    if (!window.CustomEvent) { return; }
    el.dispatchEvent(new CustomEvent('tm-solved', {bubbles: !!bubbles, detail: detail}));
    el.dispatchEvent(new CustomEvent('ak-solved', {bubbles: !!bubbles, detail: detail}));
  }

  root.BoardCore = {
    fit: fit, render: render,
    pageZoom: pageZoom, measure: measure, rectIn: rectIn, rectsOf: rectsOf,
    closest: closest, anchor: anchor, at: at,
    ghost: ghost, Stepper: Stepper, Notes: Notes,
    drawTrail: drawTrail, stepBack: stepBack, stepForward: stepForward,
    emitSolved: emitSolved
  };
})(this);
