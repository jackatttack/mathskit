/* algebrakit engine: the expression tree and the moves on it. No DOM.
   Role: clean · Part of: algebrakit/engine · Pure

A board holds an equation (two sides) or an expression (one side, with a
goal: expand or factorise). Each side is a list of items:

    term     {id, n, d, l}                   n/d times its letters; l maps
                                             each letter to its power:
                                             {a: 1, b: 1} is ab, {x: 2} is
                                             x squared, {} is a number
    group    {id, kind: 'group', k, terms}   k times a bracket; k is a
                                             monomial {n, d, l}: 3, x, 2ab
             (root: true, optional)          ...k times the square root of
                                             its terms: 2\u03c0\u221a(l/g)
             (under: [term], optional)       ...all over a bracket:
                                             (d - b)/(a - c)
    product  {id, kind: 'product', kn, kd,   kn/kd times two brackets
              factors: [group, group]}       multiplied: (x + 2)(x + 3)

    board    {left: [item], right: [item], next: the next free id,
              expression: true for one side, goal: 'expand' | 'factorise',
              subject: a letter to make the subject, or null,
              tagLetters: true when every letter is tagged data-v in TeX,
              so a host can colour letters one by one (the shape sends
              colours: touchmaths formula questions),
              positive: true when every letter is a length, so a square
              root has one answer (the shape sends positive)}

A letter's power can be negative: {v: 1, a: -1} is v/a. Dividing a side
by a letter is how a subject is freed: at = v - u becomes t = (v - u)/a,
the bracket's factor being {n: 1, d: 1, l: {a: -1}}.

Fractions stay unreduced until the student simplifies them (the tree
decides when simplification happens, so each step can be seen and
animated). Items keep their id through every move: the board uses ids to
fly each piece from where it was to where it lands.

Every move returns {ok: true, eq, label, word, effects, working} with a
new board (the old one is never changed), or {ok: false, reason} saying in
plain words why the move is not allowed. working, when present, is TeX to
show for a moment before the result settles (3 x x + 3 x 4).

    across(eq, id)           move a term or bracket to the other side
    collect(eq, from, to)    add a term onto a like term beside it
    divide(eq, id)           divide both sides by what multiplies a side
    expand(eq, id)           multiply out a bracket, or both brackets
    split(eq, id, factorId)  (x + 2)(x + 3) -> x(x + 3) + 2(x + 3)
    absorb(eq, id, factorId) 4(x - 1)(x + 3) -> (4x - 4)(x + 3)
    factorise(eq, side, ids) common factor out, else two brackets; ids
                             (optional) picks which terms of the side
    simplify(eq, id)         reduce a fraction
    swap(eq)                 swap the sides
    reorder(eq, id, otherId) swap two pieces in the same place (a side or
                             one bracket): 3b + 2a -> 2a + 3b
    substitute(eq, letter, value)  put a number in place of a letter
                             everywhere: v = u + at, t = 5 -> v = u + 5a
    root(eq, id)             square root both sides, for lengths (a board
                             with positive): c\u00b2 = 25 -> c = 5
    name(eq, letter, input)  a named letter takes its input: S drawn as
                             sin \u03b8 becomes sin 30\u00b0, worth 1/2 on a tap
    power(eq, id, index)     work out one held number's power: 3\u00b2 \u00d7 5 -> 9 \u00d7 5
    pair(eq, p, q)           quadratic = 0 (x\u00b2 coefficient 1): try (x + p)(x + q);
                             refused with the expansion when it does not match
    zero(eq)                 (x + 2)(x + 3) = 0 -> x + 2 = 0 or x + 3 = 0 (eq.or)
    square(eq, id)           square both sides to free a root: \u221a(l/g) = T/2\u03c0 ->
                             l/g = T\u00b2/4\u03c0\u00b2 (a subject board)
    minus(eq, id)            take a term's minus out as a -1 piece: -2x ->
                             (-1) \u00d7 2x (what a minus is)
    available(eq, id)        every valid move for one item
    solved(eq), finished(eq) the answer, or the goal reached
*/
(function (root) {
  'use strict';

  var MINUS = '\u2212';
  var TIMES = '\u00d7';
  var CANCEL_COLOUR = '#ff7b72';

  // --- Numbers and monomials ------------------------------------------------

  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { var t = a % b; a = b; b = t; }
    return a || 1;
  }

  // Keep the denominator positive; never reduce here (simplify does that).
  function normal(n, d) {
    return d < 0 ? {n: -n, d: -d} : {n: n, d: d};
  }

  function isGroup(item) { return item.kind === 'group'; }
  function isProduct(item) { return item.kind === 'product'; }
  function isTerm(item) { return !item.kind; }

  // --- Letters: {a: 1, b: 2} is a b squared. Letters with power 0 are never
  // kept, so {} is a number and two monomials are like exactly when their
  // letter maps match.

  function letterNames(l) { return Object.keys(l).sort(); }

  function copyLetters(l) {
    var out = {};
    letterNames(l).forEach(function (v) { out[v] = l[v]; });
    return out;
  }

  // Total power: 3 for a b squared, 0 for a number.
  function degree(m) {
    return letterNames(m.l).reduce(function (sum, v) { return sum + m.l[v]; }, 0);
  }

  function hasLetters(m) { return letterNames(m.l).length > 0; }

  // Letters on top (positive powers) or underneath (negative powers).
  function topLetters(m) {
    var out = {};
    letterNames(m.l).forEach(function (v) { if (m.l[v] > 0) { out[v] = m.l[v]; } });
    return out;
  }

  function bottomLetters(m) {
    var out = {};
    letterNames(m.l).forEach(function (v) { if (m.l[v] < 0) { out[v] = -m.l[v]; } });
    return out;
  }

  function isEmpty(l) { return Object.keys(l).length === 0; }

  // Is anything written underneath: a number (x/3) or a letter (v/a)?
  function hasBottom(m) { return m.d > 1 || !isEmpty(bottomLetters(m)); }

  // 1 divided by a monomial: 2a becomes 1/(2a), v/a becomes a/v.
  function inverse(m) {
    var f = normal(m.d, m.n);
    var l = {};
    letterNames(m.l).forEach(function (v) { l[v] = -m.l[v]; });
    return {n: f.n, d: f.d, l: l};
  }

  // The family of a monomial's letters, the same for like terms: 'x1',
  // 'x2', 'a1b1', or 'n' for a number. The board colours by family.
  function family(m) {
    var names = letterNames(m.l);
    return names.length ? names.map(function (v) { return v + m.l[v]; }).join('') : 'n';
  }

  function sameLetters(a, b) { return family(a) === family(b); }

  // The only letter of a monomial in one letter (x, 3x\u00b2), else null.
  function onlyLetter(m) {
    var names = letterNames(m.l);
    return names.length === 1 ? names[0] : null;
  }

  // A monomial times a monomial: 3 times 2x is 6x, x times x is x^2,
  // a times b is ab.
  function times(a, b) {
    var f = normal(a.n * b.n, a.d * b.d);
    var l = copyLetters(a.l);
    letterNames(b.l).forEach(function (v) {
      l[v] = (l[v] || 0) + b.l[v];
      if (!l[v]) { delete l[v]; }             // a times 1/a: the a cancels
    });
    return {n: f.n, d: f.d, l: l};
  }

  function monomial(t) { return {n: t.n, d: t.d, l: copyLetters(t.l)}; }

  // A number as a monomial: the factor in front of a pair of brackets.
  function number(n, d) { return {n: n, d: d, l: {}}; }

  // A held factor (see Held numbers), copied: lead marks a -1 taken out
  // of a minus, drawn before the coefficient.
  function copyHeld(f) {
    var out = {n: f.n, d: f.d, p: f.p, v: f.v};
    if (f.lead) { out.lead = true; }
    return out;
  }

  // A term with this id and the value of monomial m.
  function termOf(id, m) {
    var t = {id: id, n: m.n, d: m.d, l: copyLetters(m.l)};
    if (m.h && m.h.length) { t.h = m.h.map(copyHeld); }
    return t;
  }

  // --- Held numbers -----------------------------------------------------------
  //
  // A number put in for a letter never multiplies by itself (2026-12-04,
  // it is a step the student acknowledges). A term keeps the numbers
  // it is waiting to multiply as held factors, t.h: [{n, d, p, v}] (value
  // n/d to the power p, from letter v), drawn 2 \u00d7 3w or 16\u00b2. The
  // student multiplies them (multiply: a tap, or one dragged onto another)
  // or drags one across = to divide both sides by it. Until then the term
  // takes part in nothing else: collect, factorise, expand and the rest say
  // to multiply first.

  function held(item) { return !!(item && isTerm(item) && item.h && item.h.length); }

  function heldValue(f) { return power({n: f.n, d: f.d}, f.p || 1); }

  function heldText(f) {
    var body = numberText(f.n, f.d).replace('-', MINUS);
    if (f.n < 0) { body = '(' + body + ')'; }
    return (f.p || 1) > 1 ? body + (SUPERSCRIPTS[f.p] || '^' + f.p) : body;
  }

  // The factors a held term multiplies: its coefficient (index 0) and each
  // held number (1, 2...).
  function factorsText(t) {
    var coefficient = numberText(t.n, t.d).replace('-', MINUS);
    // A 1 in front of letters is not written (3 x x); a number keeps it (6 x 1).
    if (Math.abs(t.n) === 1 && t.d === 1 && (!t.l || hasLetters(t))) { coefficient = t.n < 0 ? MINUS : ''; }
    return displayOrder(t).map(function (i) { return i === 0 ? coefficient : heldText(t.h[i - 1]); })
                          .filter(Boolean).join(' ' + TIMES + ' ');
  }

  // The order a held term's factors are written in (indexes, 0 the
  // coefficient): a -1 taken out of a minus (lead) first, (-1) \u00d7 2x;
  // then the coefficient; then the rest as they came.
  function displayOrder(t) {
    var leads = [], rest = [];
    (t.h || []).forEach(function (f, i) { (f.lead ? leads : rest).push(i + 1); });
    return leads.concat([0], rest);
  }

  // A term whose coefficient is just 1 (or -1) takes its first plain,
  // positive held number as its coefficient: 1 x 3w reads 3w, -1 x 3 is
  // -3. A negative stays held: -(-3) is the student's to work out.
  function settle(t) {
    while (held(t) && Math.abs(t.n) === 1 && t.d === 1 && (t.h[0].p || 1) === 1 && t.h[0].n > 0) {
      var first = t.h.shift();
      var made = normal(t.n * first.n, first.d);
      t.n = made.n;
      t.d = made.d;
    }
    if (t.h && !t.h.length) { delete t.h; }
    return t;
  }

  function absoluteHeld(t) { return {n: Math.abs(t.n), d: t.d, h: t.h}; }

  function multiplyFirst(item) {
    return fail('Multiply ' + factorsText(item) + ' first.');
  }

  function firstHeld(items) {
    var found = null;
    function walk(item) {
      if (found) { return; }
      if (isGroup(item)) { item.terms.concat(item.under || []).forEach(walk); }
      else if (isProduct(item)) { item.factors.forEach(walk); }
      else if (held(item)) { found = item; }
    }
    items.forEach(walk);
    return found;
  }

  // Multiply held factors of a term: a and b (indexes, 0 the coefficient)
  // into one, or every factor into the coefficient when a is not given.
  function multiply(eq, id, a, b) {
    var found = find(eq, id);
    if (!found || !isTerm(found.term)) { return fail('That piece is not in the equation.'); }
    if (!held(found.term)) { return fail('There is nothing to multiply there.'); }
    var out = copy(eq);
    var t = find(out, id).term;
    var before = factorsText(t);
    var factors = [{n: t.n, d: t.d, p: 1}].concat(t.h);
    var picked = a === undefined || a === null ? factors.map(function (f, i) { return i; })
                                                : [Math.min(a, b), Math.max(a, b)];
    if (picked.some(function (i) { return i < 0 || i >= factors.length; }) || picked[0] === picked[1]) {
      return fail('Pick two numbers in the same term.');
    }
    var made = {n: 1, d: 1};
    picked.forEach(function (i) { var v = heldValue(factors[i]); made = normal(made.n * v.n, made.d * v.d); });
    var shown = displayOrder(t).filter(function (i) { return picked.indexOf(i) >= 0; })
                      .filter(function (i) { return i > 0 || !(Math.abs(t.n) === 1 && t.d === 1); })
                      .map(function (i) { return i === 0 ? numberText(t.n, t.d).replace('-', MINUS) : heldText(factors[i]); });
    if (Math.abs(t.n) === 1 && t.d === 1 && t.n < 0 && picked[0] === 0 && shown.length) { shown[0] = MINUS + shown[0]; }
    var label = shown.join(' ' + TIMES + ' ') + ' = ' + byText(made.n, made.d);
    var into = {n: made.n, d: made.d, p: 1};
    var kept = factors.filter(function (f, i) { return picked.indexOf(i) < 0; });
    kept.splice(picked[0], 0, into);
    t.n = kept[0].n;
    t.d = kept[0].d;
    t.h = kept.slice(1);
    settle(t);
    if (picked.length === 1 || (held(t) && before === factorsText(t))) { return fail('There is nothing to multiply there.'); }
    return done(out, label, 'multiply ' + label, {multiplied: [id]});
  }

  // Work out one held number's power on its own (2026-12-04: 3\u00b2 \u00d7 5
  // is 9 \u00d7 5 first, then 45 as a step of its own). index is the held
  // number's (1, 2...; the coefficient never has a power).
  function powerOut(eq, id, index) {
    var found = find(eq, id);
    if (!found || !held(found.term)) { return fail('There is nothing to work out there.'); }
    var f = found.term.h[index - 1];
    if (!f || (f.p || 1) < 2) { return fail('That number has no power to work out.'); }
    var out = copy(eq);
    var t = find(out, id).term;
    var g = t.h[index - 1];
    var worth = heldValue(g);
    var label = heldText(g) + ' = ' + byText(worth.n, worth.d);
    var made = {n: worth.n, d: worth.d, p: 1, v: g.v};
    if (g.lead) { made.lead = true; }
    t.h[index - 1] = made;
    settle(t);
    return done(out, label, 'work out ' + label, {multiplied: [id]});
  }

  // Is any held number of this term still to the power (3\u00b2)? Its index, or 0.
  function firstPower(t) {
    var h = (t && t.h) || [];
    for (var i = 0; i < h.length; i++) { if ((h[i].p || 1) > 1) { return i + 1; } }
    return 0;
  }

  // Take a term's minus out as a piece of its own (2026-12-04: it
  // teaches what a minus is): -2x becomes (-1) \u00d7 2x, the -1 held like a
  // number put in. Tap to multiply it back, or drag the -1 across = to
  // multiply both sides by -1. Terms outside brackets only.
  function minus(eq, id) {
    var found = find(eq, id);
    if (!found || !isTerm(found.term)) { return fail('Only a term can lose its minus.'); }
    if (found.group || found.product) { return fail(INSIDE); }
    if (found.term.n >= 0) { return fail('There is no minus there.'); }
    var body = bodyText(found.term);
    var out = copy(eq);
    var t = find(out, id).term;
    t.n = -t.n;
    t.h = [{n: -1, d: 1, p: 1, lead: true}].concat(t.h || []);
    var label = MINUS + body + ' = (' + MINUS + '1) ' + TIMES + ' ' + body;
    return done(out, label, 'take the minus out: ' + label, {flipped: [id]});
  }

  // One letter to the first power: {x: 1}.
  function single(v) { var l = {}; l[v] = 1; return l; }

  // An item's number: a term's coefficient, a bracket's or product's factor.
  function ratio(item) {
    if (isGroup(item)) { return {n: item.k.n, d: item.k.d}; }
    if (isProduct(item)) { return {n: item.kn, d: item.kd}; }
    return {n: item.n, d: item.d};
  }

  function setRatio(item, f) {
    if (isGroup(item)) { item.k.n = f.n; item.k.d = f.d; }
    else if (isProduct(item)) { item.kn = f.n; item.kd = f.d; }
    else { item.n = f.n; item.d = f.d; }
  }

  function reducible(item) {
    var f = ratio(item);
    return f.d !== 1 && (gcd(f.n, f.d) > 1 || f.n === 0);
  }

  function isOne(item) {
    var f = ratio(item);
    return f.n === f.d && !held(item) && (!isGroup(item) || !hasLetters(item.k));
  }

  function like(a, b) { return isTerm(a) && isTerm(b) && sameLetters(a, b); }

  // --- Building -------------------------------------------------------------

  // From the plain shape Python sends. A term is {n, d, v, p} for one
  // letter (v '' for a number) or {n, d, l} for any letters; a bracket is
  // {k, kd, kv, kp, terms} (or kl for its factor's letters); a product is
  // {k, kd, factors: [bracket, bracket]}; right is null for an expression.
  function lettersFrom(l, v, p) {
    var out = {};
    if (l) {
      Object.keys(l).forEach(function (name) { if (l[name]) { out[name] = l[name]; } });
    } else if (v) {
      out[v] = p || 1;
    }
    return out;
  }

  function make(shape) {
    var next = 1;
    function term(t) {
      return {id: next++, n: t.n, d: t.d || 1, l: lettersFrom(t.l, t.v, t.p)};
    }
    function group(t) {
      var g = {id: next++, kind: 'group', terms: []};
      g.k = {n: t.k === undefined ? 1 : t.k, d: t.kd || 1, l: lettersFrom(t.kl, t.kv, t.kp)};
      g.terms = t.terms.map(term);
      if (t.under) { g.under = t.under.map(term); }
      if (t.root) { g.root = true; }
      return g;
    }
    function item(t) {
      if (t.factors) {
        var product = {id: next++, kind: 'product', kn: t.k === undefined ? 1 : t.k,
                       kd: t.kd || 1, factors: []};
        product.factors = t.factors.map(group);
        return product;
      }
      return t.terms ? group(t) : term(t);
    }
    var eq = {left: shape.left.map(item), right: (shape.right || []).map(item)};
    eq.expression = !shape.right;
    eq.goal = shape.goal || null;
    eq.subject = shape.subject || null;
    eq.tagLetters = !!shape.colours;
    eq.positive = !!shape.positive;
    eq.simplest = !!shape.simplest;   // a subject board solved only once worked right out (simplest)
    // Named letters: a letter written as something else (S as sin 30\u00b0),
    // {letter: {tex, text, constant}} (constant: \u03c0, which an answer may
    // keep: solved), with its value {letter: {n, d}}: a tap puts the
    // value in (valueMove).
    eq.names = shape.names || null;
    eq.values = shape.values || null;
    eq.next = next;
    return eq;
  }

  function copyItem(t) {
    if (isGroup(t)) {
      var g = {id: t.id, kind: 'group', k: monomial(t.k), terms: t.terms.map(copyItem)};
      if (t.under) { g.under = t.under.map(copyItem); }
      if (t.root) { g.root = true; }
      return g;
    }
    if (isProduct(t)) {
      return {id: t.id, kind: 'product', kn: t.kn, kd: t.kd, factors: t.factors.map(copyItem)};
    }
    return termOf(t.id, t);
  }

  function copy(eq) {
    return {left: eq.left.map(copyItem), right: eq.right.map(copyItem), next: eq.next,
            expression: eq.expression, goal: eq.goal, subject: eq.subject,
            tagLetters: eq.tagLetters, positive: eq.positive, names: eq.names, values: eq.values,
            simplest: eq.simplest, or: eq.or ? eq.or.map(copy) : undefined};
  }

  // Where an item is: its side, the list it sits in (a side, a bracket's
  // terms, or a product's factors), its index there, the bracket it is in
  // and the product it is in (null at the top level). Terms inside
  // group.under are intentionally skipped: a bottom bracket moves as one
  // piece via its group's id.
  function find(eq, id) {
    var sides = ['left', 'right'];
    function at(side, list, index, group, product) {
      return {side: side, other: side === 'left' ? 'right' : 'left', list: list, index: index,
              term: list[index], group: group, product: product};
    }
    function inGroup(side, g, product) {
      for (var j = 0; j < g.terms.length; j++) {
        if (g.terms[j].id === id) { return at(side, g.terms, j, g, product); }
      }
      return null;
    }
    for (var s = 0; s < 2; s++) {
      var items = eq[sides[s]];
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item.id === id) { return at(sides[s], items, i, null, null); }
        if (isGroup(item)) {
          var found = inGroup(sides[s], item, null);
          if (found) { return found; }
        }
        if (isProduct(item)) {
          for (var f = 0; f < item.factors.length; f++) {
            if (item.factors[f].id === id) { return at(sides[s], item.factors, f, null, item); }
            var inner = inGroup(sides[s], item.factors[f], item);
            if (inner) { return inner; }
          }
        }
      }
    }
    return null;
  }

  function fail(reason) { return {ok: false, reason: reason}; }

  function done(eq, label, word, effects, working) {
    return {ok: true, eq: eq, label: label, word: word, effects: effects || {},
            working: working || null};
  }

  // --- Words for a move -----------------------------------------------------

  function numberText(n, d) {
    var f = normal(n, d);
    var g = gcd(f.n, f.d);
    f = {n: f.n / g, d: f.d / g};
    return f.d === 1 ? String(f.n) : f.n + '/' + f.d;
  }

  var SQUARES = {2: '\u00b2', 3: '\u00b3'};

  // ab, x\u00b2, a\u00b2b: letters (a map of positive powers) in
  // alphabetical order.
  function powersText(l) {
    return letterNames(l).map(function (v) {
      var p = l[v];
      return v + (p === 1 ? '' : (SQUARES[p] || '^' + p));
    }).join('');
  }

  // The letters of a monomial as written: ab, x\u00b2, or 1/a when the
  // letter is underneath.
  function lettersText(m) {
    return monoText({n: 1, d: 1, l: m.l});
  }

  // A monomial without its sign: 3x, x\u00b2, 7, 2x/3, v/a, 2A/b (as it is
  // written: letters with negative powers go underneath).
  function monoText(m) {
    var parts = numberText(Math.abs(m.n), m.d).split('/');
    var upper = powersText(topLetters(m)), lower = powersText(bottomLetters(m));
    var top = (parts[0] === '1' && upper ? '' : parts[0]) + upper;
    var bottom = (parts[1] || '') + lower;
    return bottom ? top + '/' + bottom : top;
  }

  function sideText(items) {
    return items.map(function (t, index) {
      var negative = ratio(t).n < 0;
      var sign = index === 0 ? (negative ? MINUS : '') : (negative ? ' ' + MINUS + ' ' : ' + ');
      return sign + bodyText(t);
    }).join('');
  }

  // '3x', 'x\u00b2', '7', '3(x + 4)', '(x + 2)(x + 3)', without a sign.
  function bodyText(item) {
    if (isGroup(item) && item.under) {         // (d - b)/(a - c), 4/(y - 1)
      var unit = item.k.n === item.k.d || -item.k.n === item.k.d;
      var plainTop = unit && isEmpty(item.k.l);
      var inside = sideText(item.terms);
      var over = plainTop ? (item.terms.length > 1 ? '(' + inside + ')' : inside)
                          : monoText(item.k) + '(' + inside + ')';
      return over + '/' + bracketText(item.under);
    }
    if (isGroup(item) && item.root) {          // 2\u03c0\u221a(l/g), \u221a(u\u00b2 + 2as)
      var outside = isOne(item) ? '' : monoText(item.k);
      return outside + '\u221a(' + sideText(item.terms) + ')';
    }
    if (isGroup(item)) {
      if (hasBottom(item.k)) {                  // (x + 5)/2, (v - u)/a, a(x + 2)/x
        var front = {n: Math.abs(item.k.n), d: 1, l: topLetters(item.k)};
        var top = front.n === 1 && isEmpty(front.l) ? '' : monoText(front);
        var under = (item.k.d > 1 ? item.k.d : '') + powersText(bottomLetters(item.k));
        return top + '(' + sideText(item.terms) + ')/' + under;
      }
      var k = isOne(item) ? '' : monoText(item.k);
      return k + '(' + sideText(item.terms) + ')';
    }
    if (isProduct(item)) {
      var size = numberText(Math.abs(item.kn), item.kd);
      return (size === '1' ? '' : size) +
             item.factors.map(function (f) { return '(' + sideText(f.terms) + ')'; }).join('');
    }
    if (held(item)) {
      var lettersPart = lettersText(item);
      var numbersPart = factorsText({n: Math.abs(item.n), d: item.d, h: item.h, l: item.l});
      if (lettersPart === '1') { return numbersPart; }
      // With no number of its own in front, the letters are a factor too: 3 x x.
      return numbersPart + (Math.abs(item.n) === 1 && item.d === 1 ? ' ' + TIMES + ' ' : '') + lettersPart;
    }
    return monoText(item);
  }

  function bracketText(terms) { return '(' + sideText(terms) + ')'; }

  function byText(n, d) { return numberText(n, d).replace('-', MINUS); }

  // --- Moves ----------------------------------------------------------------

  var NO_EQUALS = 'There is no equals sign here: this is an expression.';
  var INSIDE = 'That is inside a bracket. Expand the bracket first.';

  // Move a term or a bracket to the other side: it lands with its sign changed.
  function across(eq, id) {
    if (eq.expression) { return fail(NO_EQUALS); }
    var found = find(eq, id);
    if (!found) { return fail('That piece is not in the equation.'); }
    if (found.group || found.product) { return fail(INSIDE); }
    var out = copy(eq);
    var item = out[found.side].splice(found.index, 1)[0];
    var f = ratio(item);
    setRatio(item, {n: -f.n, d: f.d});
    var other = out[found.other];
    if (other.length === 1 && isTerm(other[0]) && other[0].n === 0) { other.pop(); }
    other.push(item);
    // Taking +3 from both sides is written -3; taking -3 is written +3.
    var negative = ratio(item).n < 0;
    var op = (negative ? MINUS : '+') + bodyText(item);
    var word = (negative ? 'subtract ' : 'add ') + bodyText(item) + ' on both sides';
    return done(out, op, word, {flipped: [id]});
  }

  // Add one term onto a like term in the same place (same side, or the same
  // bracket).
  function collect(eq, fromId, toId) {
    var from = find(eq, fromId);
    var to = find(eq, toId);
    if (!from || !to || fromId === toId) { return fail('Pick two different pieces.'); }
    // Multiply before you add (2026-12-04): 3 + 2 \u00d7 5 is not 5 \u00d7 5.
    var waiting = held(from.term) ? from.term : held(to.term) ? to.term : null;
    if (waiting) { return fail('Multiply before you add: ' + factorsText(absoluteHeld(waiting)) + ' first.'); }
    if (!isTerm(from.term) || !isTerm(to.term)) {
      return fail('A bracket cannot be collected. Expand it first.');
    }
    if (from.side !== to.side) {
      return fail('Like terms are collected on the same side. Move one across first.');
    }
    if (from.list !== to.list) {
      return fail('One of those is inside a bracket. Expand the bracket first.');
    }
    if (!like(from.term, to.term)) {
      return fail(bodyText(from.term) + ' and ' + bodyText(to.term) + ' are not like terms.');
    }
    var out = copy(eq);
    var list = find(out, toId).list;
    var target = list[to.index];
    var source = list[from.index];
    var sum = target.d === source.d ? {n: target.n + source.n, d: target.d}
                                    : normal(target.n * source.d + source.n * target.d,
                                             target.d * source.d);
    target.n = sum.n;
    target.d = sum.d;
    list.splice(from.index, 1);
    var effects = {merged: [[fromId, toId]]};
    // A sum of nothing disappears, unless it is the last term in a bracket.
    if (target.n === 0 && (list.length > 1 || !from.group)) {
      list.splice(list.indexOf(target), 1);
      effects.vanished = [toId];
    }
    var label = hasLetters(target) ? 'collect ' + lettersText(target) : 'add numbers';
    var word = hasLetters(target) ? 'collect the ' + lettersText(target) + ' terms' : 'add the numbers';
    return done(out, label, word, effects);
  }



  // Does an item hold the letter anywhere (a term, a bracket's factor or
  // inside it, either bracket of a pair)?
  function holds(item, letter) {
    if (isGroup(item)) {
      return !!item.k.l[letter] || item.terms.concat(item.under || []).some(function (t) { return holds(t, letter); });
    }
    if (isProduct(item)) { return item.factors.some(function (f) { return holds(f, letter); }); }
    return !!item.l[letter];
  }

  // What dividing by this item divides by. A lone term has two pieces a
  // student can drag: its top coefficient (the 3 of 3x; on a subject board
  // everything on top but the subject, the a of at) and what is underneath
  // (the 3 of x/3, the 2 of bh/2). part picks one: 'top' divides both sides
  // by the top coefficient, 'bottom' multiplies both sides by what is
  // underneath, one step each. Without part: the top, unless that is just 1.
  // A lone bracket divides by its factor. Null with a reason when it cannot.
  function divisor(eq, item, part) {
    var subject = eq.subject;
    if (isTerm(item) && part && String(part).indexOf('held:') === 0) {
      var index = +String(part).slice(5);
      var factor = held(item) && item.h[index - 1];
      if (!factor) { return {reason: 'That number is not in this term.'}; }
      var worth = heldValue(factor);
      return {by: number(worth.n, worth.d), held: index};
    }
    if (isTerm(item)) {
      var top = {n: item.n, d: 1, l: {}};
      if (subject && item.l[subject] > 0) {
        top.l = topLetters(item);
        delete top.l[subject];
      }
      var bottom = {n: 1, d: item.d, l: {}};
      letterNames(item.l).forEach(function (v) { if (item.l[v] < 0) { bottom.l[v] = item.l[v]; } });
      if (!part) { part = hasBottom(item) && isUnit(top) ? 'bottom' : 'top'; }
      if (part === 'bottom') {
        return hasBottom(item) ? {by: bottom} : {reason: 'Nothing is underneath ' + bodyText(item) + '.'};
      }
      if (!hasLetters(item)) { return {reason: 'Only the number in front of a letter can divide.'}; }
      return {by: top};
    }
    if (isGroup(item)) {
      var k = monomial(item.k);
      // The number in front of a fraction bracket by itself: the 5 of
      // 5(x + 6)/7 across = divides both sides by 5 (2026-12-04).
      if (part === 'front' && hasBottom(k)) {
        var ahead = {n: k.n, d: 1, l: topLetters(k)};
        if (topLettersHeld(ahead, subject) && !isEmpty(ahead.l)) {
          return {reason: 'Dividing by ' + lettersText(ahead) + ' can lose an answer. Expand instead.'};
        }
        return {by: ahead, front: true};
      }
      // Its bottom dragged by itself: (x - 3)/2 and 3(x - 3)/2 give their 2
      // (2026-12-04: the bottom is the piece the student moves).
      if (part === 'factor' && hasBottom(k)) {
        var under = {n: 1, d: k.d, l: {}};
        letterNames(k.l).forEach(function (v) { if (k.l[v] < 0) { under.l[v] = k.l[v]; } });
        return {by: under};
      }
      if (topLettersHeld(k, subject)) {
        return {reason: 'Dividing by ' + lettersText(item.k) + ' can lose an answer. Expand instead.'};
      }
      return {by: k};
    }
    return {reason: 'Expand the brackets first.'};
  }

  // A bracket's factor may divide by a letter only on a subject board, and
  // never by the subject itself (x(x + 2) = 0 would lose x = 0).
  function topLettersHeld(k, subject) {
    return letterNames(k.l).some(function (v) { return !subject || v === subject; });
  }

  function isUnit(m) { return m.n === m.d && !hasLetters(m); }

  // Divide everything in an item by a number c = cn/cd (multiply by cd/cn).
  function scale(item, cn, cd) {
    var f = ratio(item);
    setRatio(item, normal(f.n * cd, f.d * cn));
  }

  // The words for dividing by c: "multiply both sides by 3" when c is 1/3
  // or 1/a, else "divide both sides by 2/3", "divide both sides by a".
  function divideWords(c) {
    var minus = c.n < 0 ? MINUS : '';
    if (Math.abs(c.n) === 1 && isEmpty(topLetters(c))) {
      var by = minus + monoText({n: c.d, d: 1, l: bottomLetters(c)});
      return {label: TIMES + by, word: 'multiply both sides by ' + by};
    }
    var size = minus + monoText(absolute(c));
    return {label: '\u00f7' + size, word: 'divide both sides by ' + size};
  }

  // Divide both sides by what multiplies the whole of one side: the
  // coefficient of a lone term, or the factor of a lone bracket. On a
  // subject board that can be letters: at = v - u becomes t = (v - u)/a.
  // part ('top' or 'bottom', see divisor) picks which piece of a term.
  function divide(eq, id, part) {
    if (eq.expression) { return fail(NO_EQUALS); }
    var found = find(eq, id);
    if (!found) { return fail('That piece is not in the equation.'); }
    var item = found.term;
    if (found.group || found.product) { return fail(INSIDE); }
    if (isGroup(item) && item.under) { return timesUnder(eq, found); }
    if (isGroup(item) && item.root && part === 'bracket') { return fail('Square both sides to free what is inside a root.'); }
    if (isGroup(item) && part === 'bracket') {
      return eq.subject ? divideByBracket(eq, found)
                        : fail('Dividing by a bracket can lose an answer. Expand instead.');
    }
    if (isGroup(item) && eq.subject && part !== 'factor' && item.k.l[eq.subject] > 0) {
      return divideByBracket(eq, found);
    }
    var d = divisor(eq, item, part);
    if (!d.by) { return fail(d.reason); }
    var c = d.by;
    if (isUnit(c)) {
      return fail(isTerm(item) ? lettersText(item) + ' is already on its own.'
                               : 'Nothing multiplies that bracket.');
    }
    if (eq[found.side].length > 1) {
      // A bottom dragged across with company on its side multiplies every
      // term of both sides by it (fractional equations, 2026-12-04).
      if (Math.abs(c.n) === 1 && c.d > 1 && !hasLetters(c)) { return multiplyThrough(eq, c.d * c.n, id); }
      return fail((c.n < 0 ? MINUS : '') + monoText(c) + ' only multiplies ' + bodyText(item) +
                  ', not the whole side. Clear the rest of the side first.');
    }
    var theirs = eq[found.other];
    var byLetters = hasLetters(c);
    if (byLetters && theirs.some(isProduct)) { return fail('Expand the other side first.'); }
    if (byLetters && theirs.length > 1 && !theirs.every(isTerm)) {
      return fail('Expand the brackets on the other side first.');
    }
    var out = copy(eq);
    var mine = out[found.side][0];
    var effects = {freed: [id]};
    if (isGroup(mine)) {
      // What is left of the factor: nothing (the bracket opens, its terms
      // stay), or the top when only the bottom went: 3(x - 3)/2 times 2 is
      // 6(x - 3)/2, for the student to cancel.
      var keptK = times(mine.k, inverse(c));
      if (d.front) {                          // 5(x + 6)/7 over 5: (x + 6)/7, the 7 kept
        keptK = {n: 1, d: mine.k.d, l: {}};
        letterNames(mine.k.l).forEach(function (v) { if (mine.k.l[v] < 0) { keptK.l[v] = mine.k.l[v]; } });
      }
      if (isUnit(keptK) && mine.root) {       // 2\u03c0\u221a(l/g) over 2\u03c0: the root stays, alone
        mine.k = number(1, 1);
        effects.scaled = [id];
      } else if (isUnit(keptK)) {
        out[found.side] = mine.terms;
        effects.unwrapped = [id];
      } else {
        mine.k = keptK;
        effects.scaled = [id];
      }
    } else {
      // The piece dragged away leaves the term: 3x/3 is x, bh/2 times 2 is
      // bh, 2x/3 over 2 is x/3 (reduced: the student chose to remove it).
      // A held number dragged across goes by itself; the rest stay held.
      var keptHeld = (mine.h || []).filter(function (f, i) { return i !== (d.held || 0) - 1; });
      var left = d.held ? {n: mine.n, d: mine.d, l: copyLetters(mine.l)} : times(mine, inverse(c));
      var g = gcd(left.n, left.d);
      out[found.side][0] = settle(termOf(id, {n: left.n / g, d: left.d / g, l: left.l, h: keptHeld}));
    }
    var other = out[found.other];
    // A whole side over a letter, or over a number on a subject board, is
    // written as one fraction: (v - u)/a, (y + 4)/3. Elsewhere a number
    // divides each term: 3x + 6 = 12 becomes x + 6/3 = 12/3.
    var wrap = byLetters || (eq.subject && other.length > 1 && other.every(isTerm));
    // Multiplying across onto several terms (the 10 of 540/10 dragged over
    // 3x + 4) puts them in a bracket, 10(3x + 4), for the student to expand
    // (2026-12-04). A divide still shares out term by term.
    var timesWhole = Math.abs(c.n) === 1 && c.d > 1 && !byLetters;
    if (!wrap && timesWhole && other.length > 1 && other.every(isTerm)) {
      var bracket = {id: out.next++, kind: 'group', k: number(c.n * c.d, 1), terms: other};
      out[found.other] = [bracket];
      effects.gathered = [bracket.id];
    } else if (!wrap) {
      other.forEach(function (t) { scale(t, c.n, c.d); });
      effects.scaled = other.map(function (t) { return t.id; });
    } else if (other.length === 1 && isTerm(other[0])) {
      other[0] = termOf(other[0].id, times(other[0], inverse(c)));      // 12 over a: 12/a
      effects.scaled = [other[0].id];
    } else if (other.length === 1 && isGroup(other[0])) {
      other[0].k = times(other[0].k, inverse(c));
      effects.scaled = [other[0].id];
    } else {
      // A whole side over a letter is written as one fraction: (v - u)/a.
      // Over a negative, the minus goes into the top when that leaves a
      // term in front positive: y - 50 over -2 is (50 - y)/2, as a
      // teacher writes it, not -(y - 50)/2. All positive stays -(y + 4)/2.
      var k = inverse(c);
      if (c.n < 0 && other.some(function (t) { return t.n < 0; })) {
        other.forEach(function (t) { t.n = -t.n; });
        other = other.filter(function (t) { return t.n > 0; })
                     .concat(other.filter(function (t) { return t.n <= 0; }));
        k = inverse(absolute(c));
      }
      var group = {id: out.next++, kind: 'group', k: k, terms: other};
      out[found.other] = [group];
      effects.gathered = [group.id];
    }
    var words = divideWords(c);
    return done(out, words.label, words.word, effects);
  }

  // Subject boards only: x(a - c) = d - b, the bracket dragged across =,
  // divides both sides by the bracket: x = (d - b)/(a - c). The bracket must
  // not hold the subject (that division could lose an answer).
  function divideByBracket(eq, found) {
    var item = found.term;
    if (eq[found.side].length > 1) {
      return fail(bracketText(item.terms) + ' only multiplies ' + bodyText(item) +
                  ', not the whole side. Clear the rest of the side first.');
    }
    if (item.terms.some(function (t) { return holds(t, eq.subject); })) {
      return fail('That bracket holds ' + eq.subject + ': dividing by it can lose an answer.');
    }
    var theirs = eq[found.other];
    if (!theirs.length || !theirs.every(isTerm)) { return fail('Expand the brackets on the other side first.'); }
    var out = copy(eq);
    var mine = out[found.side][0];
    out[found.side] = [termOf(mine.id, mine.k)];           // x(a - c) leaves x
    var group = {id: out.next++, kind: 'group', k: number(1, 1), terms: out[found.other],
                 under: mine.terms};
    out[found.other] = [group];
    var by = bracketText(item.terms);
    return done(out, '÷' + by, 'divide both sides by ' + by,
                {freed: [found.term.id], gathered: [group.id]});
  }

  // A lone fraction with a bracket underneath: its bottom dragged across =
  // multiplies both sides by that bracket. y = (x + a)/(x + b) becomes
  // y(x + b) = x + a; with several terms on the other side they become a
  // pair of brackets.
  function timesUnder(eq, found) {
    var item = found.term;
    // With other terms on its side: every term is multiplied by the bracket.
    if (eq[found.side].length > 1) { return multiplyThroughBracket(eq, found); }
    var theirs = eq[found.other];
    if (!theirs.length || !theirs.every(isTerm)) { return fail('Expand the brackets on the other side first.'); }
    var out = copy(eq);
    var mine = out[found.side][0];
    var under = mine.under;
    var plain = mine.k.n === mine.k.d && isEmpty(mine.k.l);
    out[found.side] = plain ? mine.terms
                            : [{id: mine.id, kind: 'group', k: mine.k, terms: mine.terms}];
    var other = out[found.other];
    var landed;
    if (other.length === 1) {
      landed = {id: out.next++, kind: 'group', k: monomial(other[0]), terms: under};
    } else {
      landed = {id: out.next++, kind: 'product', kn: 1, kd: 1,
                factors: [{id: out.next++, kind: 'group', k: number(1, 1), terms: other},
                          {id: out.next++, kind: 'group', k: number(1, 1), terms: under}]};
    }
    out[found.other] = [landed];
    var by = bracketText(item.under);
    return done(out, TIMES + by, 'multiply both sides by ' + by,
                {freed: [item.id], gathered: [landed.id]});
  }

  // --- Multiplying through (fractional equations, 2026-12-04) ---------------
  //
  // A bottom dragged across = while its side has other terms multiplies
  // every term of both sides by it, one bottom at a time (term by term
  // teaches best). The term whose bottom was dragged loses it (x/3 -> x,
  // 2/(4 - x) -> 2: the bottom moved). Every other term shows the
  // multiplier for the student to deal with: a fraction keeps it on top to
  // cancel (x/6 -> 3x/6, (x - 3)/2 -> 3(x - 3)/2), and a term with nothing
  // underneath holds it, 3 x 5, to multiply.

  function multiplyThrough(eq, m, ownId) {
    var out = copy(eq);
    var scaled = [];
    function apply(item) {
      if (item.id === ownId) {
        if (isGroup(item)) { item.k.d = item.k.d / m; }
        else { item.d = item.d / m; }
        return;
      }
      scaled.push(item.id);
      if (isProduct(item)) { item.kn *= m; return; }
      if (isGroup(item)) { item.k.n *= m; return; }
      if (hasBottom(item)) { item.n *= m; return; }
      item.h = [{n: m, d: 1, p: 1, lead: true}].concat(item.h || []);
    }
    out.left.forEach(apply);
    out.right.forEach(apply);
    return done(out, TIMES + m, 'multiply every term by ' + m,
                {scaled: scaled, through: {from: ownId, into: scaled}});
  }

  // The same with a bracket underneath: 2/(4 - x) - 3/7 = 5 times (4 - x)
  // is 2 - 3(4 - x)/7 = 5(4 - x). Each other term takes a copy of the
  // bracket (a bracket times a bracket makes a pair) for the student to
  // expand; the fraction it came from loses its bottom.
  function multiplyThroughBracket(eq, found) {
    var item = found.term;
    var all = eq.left.concat(eq.right);
    if (firstHeld(all)) { return multiplyFirst(firstHeld(all)); }
    for (var i = 0; i < all.length; i++) {
      var other = all[i];
      if (other.id === item.id) { continue; }
      if (isProduct(other)) { return fail('Expand the brackets first.'); }
      if (isGroup(other) && other.under) { return fail('One bottom at a time: this one has company underneath.'); }
      if (isGroup(other) && hasLetters(other.k)) { return fail('Expand the brackets first.'); }
    }
    var out = copy(eq);
    var under = item.under;
    function bracketCopy() {
      return {id: out.next++, kind: 'group', k: number(1, 1),
              terms: under.map(function (t) { return termOf(out.next++, t); })};
    }
    var scaled = [];
    function through(list) {
      var made = [];
      list.forEach(function (it) {
        if (it.id === item.id) {
          var plain = it.k.n === it.k.d && isEmpty(it.k.l);
          if (plain) { made = made.concat(it.terms); }
          else { made.push({id: it.id, kind: 'group', k: it.k, terms: it.terms}); }
          return;
        }
        scaled.push(it.id);
        if (isGroup(it)) {
          made.push({id: it.id, kind: 'product', kn: it.k.n, kd: it.k.d,
                     factors: [{id: out.next++, kind: 'group', k: number(1, 1), terms: it.terms}, bracketCopy()]});
          return;
        }
        var copied = bracketCopy();
        made.push({id: it.id, kind: 'group', k: monomial(it), terms: copied.terms});
      });
      return made;
    }
    out.left = through(out.left);
    out.right = through(out.right);
    var by = bracketText(under);
    return done(out, TIMES + by, 'multiply every term by ' + by,
                {freed: [item.id], scaled: scaled, through: {from: item.id, into: scaled}});
  }

  // TeX for "a x b" shown while expanding: magnitudes only, the sign of the
  // product goes on the term.
  function workingTex(a, b) {
    return monoTex(absolute(a)) + '\\times ' + monoTex(absolute(b));
  }

  function absolute(m) { return {n: Math.abs(m.n), d: m.d, l: m.l}; }

  // A whole number k times a term, held for the student to multiply
  // (2026-12-04: expanding leaves its working, 5 x x and 5 x 6, a tap each,
  // as substituting does). The term keeps its id. x -> 5 x x, -x -> 5 x
  // (-1) x x, 3x -> 5 x 3x, 6 -> 5 x 6, x/3 -> (5 x x)/3.
  function heldTimes(k, t) {
    var made;
    if (hasLetters(t) && Math.abs(t.n) === 1) {
      made = {n: 1, d: t.d, l: copyLetters(t.l), h: [{n: k, d: 1, p: 1, lead: true}]};
      if (t.n < 0) { made.h.push({n: -1, d: 1, p: 1}); }
    } else {
      made = {n: k, d: t.d, l: copyLetters(t.l), h: [{n: t.n, d: 1, p: 1}]};
    }
    return termOf(t.id, made);
  }

  // Can a factor be held as it multiplies in: a whole number, no letters.
  function holdable(k) { return k.d === 1 && isEmpty(k.l) && Math.abs(k.n) !== 1; }

  // Multiply out a bracket (its factor into every term) or a product (every
  // term of one bracket by every term of the other). part 'front' takes only
  // the number in front of a fraction bracket in: 5(x + 6)/7 -> (5 x x +
  // 5 x 6)/7, the 7 staying underneath (2026-12-04).
  function expand(eq, id, part) {
    var found = find(eq, id);
    if (part === 'front') { return expandFront(eq, found); }
    if (found && found.product) { return expand(eq, found.product.id); }   // a bracket of a pair
    if (!found || isTerm(found.term)) { return fail('Only a bracket can be expanded.'); }
    if (found.term.under) { return fail('That fraction has a bracket underneath: multiply it across first.'); }
    if (found.term.root) { return fail('A square root does not expand: get it on its own, then square both sides.'); }
    if (firstHeld([found.term])) { return multiplyFirst(firstHeld([found.term])); }
    var out = copy(eq);
    var list = out[found.side];
    var item = list[found.index];
    var working = {};
    var made = [];
    var effects = {};
    if (isGroup(item) && holdable(item.k)) {
      made = item.terms.map(function (t) { return heldTimes(item.k.n, t); });
      effects.spread = [[id, made.map(function (t) { return t.id; })]];
      working = null;
    } else if (isGroup(item)) {
      made = item.terms.map(function (t) {
        var m = times(item.k, t);
        working[t.id] = workingTex(item.k, t);
        return termOf(t.id, m);
      });
      effects.spread = [[id, made.map(function (t) { return t.id; })]];
    } else {
      // Every term of the first bracket times every term of the second.
      // a's terms keep their ids on their first product; b's terms fly as
      // ghosts into every product they make.
      var a = item.factors[0].terms, b = item.factors[1].terms;
      var k = number(item.kn, item.kd);
      var landing = b.map(function () { return []; });
      a.forEach(function (ta) {
        b.forEach(function (tb, j) {
          var m = times(k, times(ta, tb));
          var newId = j === 0 ? ta.id : out.next++;
          working[newId] = (k.n === k.d ? '' : monoTex(absolute(k)) + '\\times ') + workingTex(ta, tb);
          made.push(termOf(newId, m));
          landing[j].push(newId);
        });
      });
      effects.spread = b.map(function (tb, j) { return [tb.id, landing[j]]; });
    }
    Array.prototype.splice.apply(list, [found.index, 1].concat(made));
    return done(out, 'expand', 'expand the brackets', effects, working);
  }

  function expandFront(eq, found) {
    if (!found || !isGroup(found.term) || found.term.under || found.term.root) {
      return fail('Only the number in front of a fraction bracket goes in this way.');
    }
    var k = found.term.k;
    if (!hasBottom(k)) { return fail('Drag the number into the bracket to expand it.'); }
    if (firstHeld([found.term])) { return multiplyFirst(firstHeld([found.term])); }
    var front = {n: k.n, d: 1, l: topLetters(k)};
    if (Math.abs(front.n) === 1 && isEmpty(front.l)) { return fail('Nothing in front of the bracket to take in.'); }
    var out = copy(eq);
    var group = find(out, found.term.id).term;
    var bottom = {n: 1, d: k.d, l: {}};
    letterNames(k.l).forEach(function (v) { if (k.l[v] < 0) { bottom.l[v] = k.l[v]; } });
    group.terms = group.terms.map(function (t) {
      return holdable(front) ? heldTimes(front.n, t) : termOf(t.id, times(front, t));
    });
    group.k = bottom;
    return done(out, 'expand', 'multiply the bracket by ' + monoText(absolute(front)),
                {spread: [[group.id, group.terms.map(function (t) { return t.id; })]], front: true});
  }

  // (x + 2)(x + 3) -> x(x + 3) + 2(x + 3): each term of one bracket
  // multiplies a copy of the other. factorId is the bracket whose terms
  // spread (the one the student dragged).
  function split(eq, id, factorId) {
    var found = find(eq, id);
    if (!found || !isProduct(found.term)) { return fail('Only two brackets multiplied can be split.'); }
    if (firstHeld([found.term])) { return multiplyFirst(firstHeld([found.term])); }
    var out = copy(eq);
    var product = out[found.side][found.index];
    var spreadIndex = product.factors[1].id === factorId ? 1 : 0;
    var spreading = product.factors[spreadIndex];
    var kept = product.factors[1 - spreadIndex];
    var k = number(product.kn, product.kd);
    var spread = [];
    var groups = spreading.terms.map(function (t, i) {
      var g = {id: out.next++, kind: 'group', k: times(k, t),
               terms: kept.terms.map(function (u) {
                 return termOf(i === 0 ? u.id : out.next++, u);
               })};
      spread.push([t.id, [g.id]]);
      return g;
    });
    Array.prototype.splice.apply(out[found.side], [found.index, 1].concat(groups));
    return done(out, TIMES + ' each term', 'multiply each term by the other bracket',
                {spread: spread});
  }

  // The number in front of a pair goes into one of its brackets:
  // 4(x - 1)(x + 3) -> (4x - 4)(x + 3). factorId is that bracket.
  function absorb(eq, id, factorId) {
    var found = find(eq, id);
    if (!found || !isProduct(found.term)) { return fail('Only the number in front of two brackets.'); }
    if (found.term.kn === found.term.kd) { return fail('Nothing multiplies those brackets.'); }
    var out = copy(eq);
    var product = out[found.side][found.index];
    var factor = product.factors.filter(function (f) { return f.id === factorId; })[0];
    if (!factor) { return fail('Drop it on one of the two brackets.'); }
    var k = number(product.kn, product.kd);
    var working = {};
    factor.terms = factor.terms.map(function (t) {
      var m = times(k, t);
      working[t.id] = workingTex(k, t);
      return termOf(t.id, m);
    });
    product.kn = 1;
    product.kd = 1;
    return done(out, monoText(k).replace('-', MINUS) + ' into a bracket',
                'multiply one bracket by ' + monoText(k),
                {spread: [[id, factor.terms.map(function (t) { return t.id; })]]}, working);
  }

  // Quadratic ax^2 + bx + c as two brackets (mx + r)(nx + s), or null.
  function twoBrackets(a, b, c) {
    if (!a || !c) { return null; }
    for (var m = 1; m <= Math.abs(a); m++) {
      if (a % m) { continue; }
      var n = a / m;
      for (var r = -Math.abs(c); r <= Math.abs(c); r++) {
        if (!r || c % r) { continue; }
        var s = c / r;
        if (m * s + n * r === b) { return [[m, r], [n, s]]; }
      }
    }
    return null;
  }

  // ax^2 + bx + c from a list of terms in one letter with powers 0 to 2,
  // at most one of each and whole-number coefficients, or null. q.v is
  // the letter.
  function quadratic(terms) {
    var q = {2: 0, 1: 0, 0: 0, v: ''}, seen = {};
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (!isTerm(t) || t.d !== 1) { return null; }
      var p = degree(t), v = onlyLetter(t);
      if (p < 0 || p > 2 || seen[p] || (p && !v) || !isEmpty(bottomLetters(t))) { return null; }
      if (p && q.v && v !== q.v) { return null; }
      if (p) { q.v = v; }
      seen[p] = true;
      q[p] = t.n;
    }
    return q[2] ? q : null;
  }

  function hasLikeTerms(terms) {
    for (var i = 0; i < terms.length; i++) {
      for (var j = i + 1; j < terms.length; j++) {
        if (like(terms[i], terms[j])) { return true; }
      }
    }
    return false;
  }

  // Factorise a side: take out the highest common factor (number and
  // letters) when there is one, else write a quadratic as two brackets.
  // where is a side ('left', 'right'), or the id of a bracket whose inside
  // is a quadratic: 2(x\u00b2 + 3x + 2) becomes 2(x + 1)(x + 2).
  // ids (optional) factorises only those terms of the side, in place:
  // 2x\u00b2 - 4x + 8 with the first two picked gives 2x(x - 2) + 8. Which
  // terms a gesture picks is the board's policy, not the engine's.
  function factorise(eq, where, ids) {
    if (typeof where === 'number') { return factoriseInside(eq, where); }
    var sideName = where;
    var whole = eq[sideName];
    var items = ids ? whole.filter(function (t) { return ids.indexOf(t.id) >= 0; }) : whole;
    if (ids && items.length !== ids.length) {
      return fail('Those are not all on the same side, outside brackets.');
    }
    if (items.length < 2) { return fail('Factorising needs two or more terms.'); }
    if (firstHeld(items)) { return multiplyFirst(firstHeld(items)); }
    for (var i = 0; i < items.length; i++) {
      if (!isTerm(items[i])) { return fail('Expand the brackets on that side first.'); }
      if (items[i].d !== 1) { return fail('Simplify the fractions on that side first.'); }
    }
    if (hasLikeTerms(items)) { return fail('Collect the like terms first.'); }
    var g = items.reduce(function (acc, t) { return gcd(acc, t.n); }, 0);
    // Letters come out too: each letter every term has, to its lowest
    // power. 3a\u00b2 + 6a takes out a; 2ab + 6a\u00b2b takes out ab.
    var shared = {};
    letterNames(items[0].l).forEach(function (v) {
      var lowest = Math.min.apply(null, items.map(function (t) { return t.l[v] || 0; }));
      if (lowest > 0) { shared[v] = lowest; }
    });
    var out = copy(eq);
    var chosen = items.map(function (t) { return t.id; });
    // Put the result where the first chosen term was; the rest leave.
    function replaceChosen(made) {
      var side = out[sideName];
      var at = side.findIndex(function (t) { return chosen.indexOf(t.id) >= 0; });
      out[sideName] = side.filter(function (t, i) { return i < at || chosen.indexOf(t.id) < 0; });
      out[sideName].splice(at, 0, made);
    }
    if (g > 1 || letterNames(shared).length) {
      // A leading minus comes out with the factor: -3x - 6 is -3(x + 2).
      if (items[0].n < 0) { g = -g; }
      var k = {n: g, d: 1, l: shared};
      var group = {id: out.next++, kind: 'group', k: k,
                   terms: out[sideName].filter(function (t) { return chosen.indexOf(t.id) >= 0; })};
      group.terms.forEach(function (t) {
        t.n = t.n / g;
        letterNames(shared).forEach(function (v) {
          t.l[v] -= shared[v];
          if (!t.l[v]) { delete t.l[v]; }
        });
      });
      replaceChosen(group);
      return done(out, 'factorise', 'take out the common factor ' + monoText(k),
                  {gathered: [group.id]});
    }
    var q = quadratic(items);
    if (!q) { return fail(sideText(items) + ' has no common factor.'); }
    var pair = twoBrackets(q[2], q[1], q[0]);
    if (!pair) { return fail(sideText(items) + ' does not factorise.'); }
    var v = q.v;
    function bracket(mr) {
      return {id: out.next++, kind: 'group', k: number(1, 1),
              terms: [termOf(out.next++, {n: mr[0], d: 1, l: single(v)}),
                      termOf(out.next++, number(mr[1], 1))]};
    }
    var product = {id: out.next++, kind: 'product', kn: 1, kd: 1,
                   factors: [bracket(pair[0]), bracket(pair[1])]};
    replaceChosen(product);
    return done(out, 'factorise', 'factorise into two brackets',
                {gathered: [product.id],
                 spread: items.map(function (t) { return [t.id, [product.id]]; })});
  }

  function factoriseInside(eq, id) {
    var found = find(eq, id);
    if (!found || !isGroup(found.term) || found.product || found.term.under) {
      return fail('Pick a bracket to factorise inside.');
    }
    if (hasLetters(found.term.k)) { return fail('Expand the bracket first.'); }
    if (firstHeld([found.term])) { return multiplyFirst(firstHeld([found.term])); }
    var q = quadratic(found.term.terms);
    var pair = q && twoBrackets(q[2], q[1], q[0]);
    if (!pair) { return fail('The inside of that bracket does not factorise into two brackets.'); }
    var out = copy(eq);
    var group = find(out, id).term;
    function bracket(mr) {
      return {id: out.next++, kind: 'group', k: number(1, 1),
              terms: [termOf(out.next++, {n: mr[0], d: 1, l: single(q.v)}),
                      termOf(out.next++, number(mr[1], 1))]};
    }
    var product = {id: id, kind: 'product', kn: group.k.n, kd: group.k.d,
                   factors: [bracket(pair[0]), bracket(pair[1])]};
    out[found.side][found.index] = product;
    return done(out, 'factorise', 'factorise the bracket into two',
                {spread: group.terms.map(function (t) { return [t.id, [id]]; })});
  }

  // Reduce a fraction (a coefficient, a number, or a bracket's factor).
  function simplify(eq, id) {
    var found = find(eq, id);
    if (!found) { return fail('That piece is not in the equation.'); }
    if (held(found.term)) { return multiplyFirst(found.term); }
    if (!reducible(found.term)) { return fail('That is as simple as it gets.'); }
    var out = copy(eq);
    var t = find(out, id).term;
    var f = ratio(t);
    var g = gcd(f.n, f.d);
    var reduced = {n: f.n / g, d: f.d / g};
    if (reduced.n === 0) { reduced.d = 1; }
    setRatio(t, reduced);
    return done(out, 'simplify', 'simplify ' + numberText(f.n, f.d), {simplified: [id]});
  }

  // Swap two pieces that sit in the same list: a side, or the inside of one
  // bracket. Nothing changes value, only the order it is written in. Each
  // piece keeps its own sign: 3b - 2a becomes -2a + 3b.
  function reorder(eq, id, otherId) {
    var a = find(eq, id), b = find(eq, otherId);
    if (!a || !b || id === otherId) { return fail('Pick two different pieces.'); }
    if (a.product || b.product) { return fail('Those are inside two brackets multiplied.'); }
    if (a.side !== b.side || a.group !== b.group) {
      return fail('Pieces swap places on the same side, or inside the same bracket.');
    }
    var out = copy(eq);
    var list = find(out, id).list;
    var first = list[a.index];
    list[a.index] = list[b.index];
    list[b.index] = first;
    return done(out, 'reorder', 'swap ' + bodyText(a.term) + ' and ' + bodyText(b.term),
                {reordered: [id, otherId]});
  }

  function swap(eq) {
    if (eq.expression) { return fail(NO_EQUALS); }
    var out = copy(eq);
    var left = out.left;
    out.left = out.right;
    out.right = left;
    return done(out, 'swap', 'swap the sides', {swapped: true});
  }

  // --- Substituting ---------------------------------------------------------

  // A number to a whole power as a fraction: 5^2 is 25/1, 2^-1 is 1/2.
  function power(value, p) {
    var n = 1, d = 1;
    for (var i = 0; i < Math.abs(p); i++) { n *= value.n; d *= value.d; }
    return p < 0 ? normal(d, n) : normal(n, d);
  }

  // TeX for a number as it goes in: 5, (-3), (1/2), with its power. It is
  // tagged data-v with the letter it replaces, so a board colouring letters
  // shows it in that letter's colour until it settles.
  function valueTex(value, p, letter) {
    var size = numberTex(Math.abs(value.n), value.d);
    var body = value.n < 0 || value.d !== 1 ? '\\left(' + (value.n < 0 ? '-' : '') + size + '\\right)' : size;
    body = '\\htmlData{v=' + letter + '}{' + body + '}';
    return p === 1 ? body : body + '^{' + p + '}';
  }

  // The working shown for a moment as a number goes into a term: 2 x 5,
  // 2 x t (a = 2 into at), 3^2. Magnitudes and the term's old sign: the
  // product's sign settles with the result.
  function substituteWorking(t, letter, value) {
    var parts = [];
    var rest = copyLetters(t.l);
    var p = rest[letter];
    delete rest[letter];
    if (Math.abs(t.n) !== 1) { parts.push(String(Math.abs(t.n))); }
    parts.push(valueTex(value, p, letter));
    var letters = powersTex(topLetters({l: rest}));
    if (letters) { parts.push(letters); }
    // Over its bottom as written (2026-12-04): bh/2 with b = 2 shows (2 x h)/2,
    // not 1/2 x 2 x h in one line.
    var top = parts.join('\\times ');
    var under = (t.d !== 1 ? String(t.d) : '') + powersTex(bottomLetters({l: rest}));
    return {negative: t.n < 0, tex: under ? '\\frac{' + top + '}{' + under + '}' : top};
  }

  // Put a number in place of a letter everywhere it appears: in terms, in a
  // bracket's factor and inside brackets. It joins each coefficient,
  // unreduced (simplifying is the student's own step): v = u + at with
  // t = 5 becomes v = u + 5a, shown first as a x 5. value is {n, d}.
  //
  // A whole number for a letter that only ever appears squared on its own
  // (c^2, not 2c^2 or c^2d) is held: the letter is named by the number, so
  // the board shows 7^2, worth 49 on a tap (valueMove), like sin 30. now
  // (valueMove's tap) puts it in at once.
  function substitute(eq, letter, value, now) {
    if (!letter || !value || !value.d) { return fail('Substitute a number for a letter.'); }
    var v = normal(value.n, value.d);
    // A value may carry letters of its own: an area of 25\u03c0 is {n: 25,
    // d: 1, l: {Q: 1}} with Q named \u03c0 (touchmaths shapes). They join the
    // term's letters wherever the number goes.
    var extra = value.l || null;
    function addLetters(m) {
      for (var name in (extra || {})) {
        if (extra.hasOwnProperty(name)) { m.l[name] = (m.l[name] || 0) + extra[name]; if (!m.l[name]) { delete m.l[name]; } }
      }
    }
    if (!now && !extra && holdsSquared(eq, letter, v)) { return hold(eq, letter, v); }
    var out = copy(eq);
    var touched = [], working = {};
    function joined(m, p) {
      var f = power(v, p);
      var made = normal(m.n * f.n, m.d * f.d);
      m.n = made.n;
      m.d = made.d;
      delete m.l[letter];
      if (p > 0) { addLetters(m); }
    }
    function walk(item) {
      if (isGroup(item)) {
        if (item.k.l[letter]) { joined(item.k, item.k.l[letter]); touched.push(item.id); }
        item.terms.forEach(walk);
        (item.under || []).forEach(walk);
      } else if (isProduct(item)) {
        item.factors.forEach(walk);
      } else if (item.l[letter]) {
        var p = item.l[letter];
        if (keeps(item, p)) {
          // Held, not multiplied: 2w with w = 3 is 2 x 3 until the student
          // multiplies (see Held numbers).
          item.h = (item.h || []).concat([{n: v.n, d: v.d, p: p, v: letter}]);
          delete item.l[letter];
          addLetters(item);
          settle(item);
        } else {
          if (p > 0) { working[item.id] = substituteWorking(item, letter, v); }
          joined(item, p);
        }
        touched.push(item.id);
      }
    }
    // A number goes straight in only where nothing multiplies: in place of
    // the letter of 1w, or under a fraction line. A tap on a held square
    // (7\u00b2) is the student working it out; now without a name puts it in
    // at once (a host's own step).
    var tapped = now && eq.names && eq.names[letter] && eq.names[letter].held;
    function keeps(item, p) {
      if (tapped || p < 0 || (now && !(eq.names && eq.names[letter]))) { return false; }
      return p > 1 || v.n < 0 || held(item) || Math.abs(item.n) !== 1;
    }
    out.left.forEach(walk);
    out.right.forEach(walk);
    if (!touched.length) { return fail('There is no ' + letter + ' here.'); }
    if (out.subject === letter) { out.subject = null; }
    var named = eq.names && eq.names[letter];
    var withLetters = byText(v.n, v.d) + letterNames(extra || {}).map(function (name) {
      return eq.names && eq.names[name] ? eq.names[name].text : name;
    }).join('');
    var label = (named ? named.text : letter) + ' = ' + withLetters;
    if (named && named.held) {
      var worth = power(v, named.held);
      label = named.text + (SUPERSCRIPTS[named.held] || '^' + named.held) + ' = ' + byText(worth.n, worth.d);
    }
    return done(out, label, 'substitute ' + label, {substituted: touched}, working);
  }

  var SUPERSCRIPTS = {2: '\u00b2', 3: '\u00b3'};

  // Does every appearance of letter sit alone and powered (c^2, -c^2), so a
  // whole number put in can wait as 7^2? Never in brackets.
  function holdsSquared(eq, letter, v) {
    if (v.d !== 1 || v.n <= 0 || (eq.names && eq.names[letter])) { return false; }
    var found = 0, alone = true;
    function walk(item) {
      if (isGroup(item)) {
        if (item.k.l[letter]) { alone = false; }
        item.terms.concat(item.under || []).forEach(walk);
      } else if (isProduct(item)) {
        item.factors.forEach(walk);
      } else if (item.l[letter]) {
        found += 1;
        var names = letterNames(item.l).filter(function (name) { return item.l[name]; });
        if (names.length !== 1 || item.l[letter] < 2 || Math.abs(item.n) !== 1 || item.d !== 1) { alone = false; }
      }
    }
    eq.left.forEach(walk);
    (eq.right || []).forEach(walk);
    return found > 0 && alone;
  }

  // The letter named by its number (drawn 7, in the letter's colour), with
  // that value for a tap.
  function hold(eq, letter, v) {
    var out = copy(eq);
    var p = 0;
    out.left.concat(out.right || []).forEach(function (item) {
      if (isTerm(item) && item.l[letter]) { p = item.l[letter]; }
    });
    out.names = {};
    out.values = {};
    var name;
    for (name in (eq.names || {})) { if (eq.names.hasOwnProperty(name)) { out.names[name] = eq.names[name]; } }
    for (name in (eq.values || {})) { if (eq.values.hasOwnProperty(name)) { out.values[name] = eq.values[name]; } }
    out.names[letter] = {tex: String(v.n), text: String(v.n), held: p};
    out.values[letter] = {n: v.n, d: 1};
    var label = letter + ' = ' + v.n;
    var touched = [];
    out.left.concat(out.right || []).forEach(function (item) { if (isTerm(item) && item.l[letter]) { touched.push(item.id); } });
    return done(out, label, 'substitute ' + label, {substituted: touched}, {});
  }

  // The move a tap on a term makes when it holds a named letter with a
  // value (sin 30\u00b0 -> 1/2): substitute that letter everywhere. Null when
  // the term has none.
  function valueMove(eq, id) {
    var found = find(eq, id);
    if (!found || !eq.values || !isTerm(found.term)) { return null; }
    var letters = letterNames(found.term.l).filter(function (v) { return eq.values[v]; });
    if (!letters.length) { return null; }
    var value = eq.values[letters[0]];
    return {kind: 'substitute', args: [letters[0], {n: value.n, d: value.d || 1}, true]};
  }

  // A named letter takes what it is waiting for (trig: S drawn as sin \u03b8;
  // \u03b8 = 30\u00b0 makes it sin 30\u00b0, worth 1/2 on a tap). The terms do not
  // change, only the letter's name and value. input: {tex, text, value:
  // {n, d}, label} (label names the step: '\u03b8 = 30\u00b0').
  function nameLetter(eq, letter, input) {
    var named = eq.names && eq.names[letter];
    if (!named || !input || !input.tex) { return fail('That does not go there.'); }
    if (eq.values && eq.values[letter]) { return fail(named.text + ' already has its value.'); }
    var touched = [];
    function walk(item) {
      if (isGroup(item)) { item.terms.concat(item.under || []).forEach(walk); }
      else if (isProduct(item)) { item.factors.forEach(walk); }
      else if (item.l[letter]) { touched.push(item.id); }
    }
    eq.left.forEach(walk);
    (eq.right || []).forEach(walk);
    if (!touched.length) { return fail('There is no ' + named.text + ' here.'); }
    var out = copy(eq);
    out.names = {};
    out.values = {};
    var key;
    for (key in eq.names) { if (eq.names.hasOwnProperty(key)) { out.names[key] = eq.names[key]; } }
    for (key in (eq.values || {})) { if (eq.values.hasOwnProperty(key)) { out.values[key] = eq.values[key]; } }
    out.names[letter] = {tex: input.tex, text: input.text || input.tex};
    if (input.value) { out.values[letter] = {n: input.value.n, d: input.value.d || 1}; }
    var label = input.label || out.names[letter].text;
    return done(out, label, 'substitute ' + label, {substituted: touched}, {});
  }

  // --- Square roots ----------------------------------------------------------

  // The square root of n/d when both are square numbers, else null.
  function squareRoot(n, d) {
    if (n < 0) { return null; }
    var a = Math.round(Math.sqrt(n)), b = Math.round(Math.sqrt(d));
    return a * a === n && b * b === d ? {n: a, d: b} : null;
  }

  // Square root both sides, for lengths (eq.positive, so there is one
  // answer): c\u00b2 = 25 becomes c = 5, 4c\u00b2 = 36 becomes 2c = 6. One side
  // is a lone square in one letter with a square number in front; the
  // other is one number, a square. Working shows the roots first.
  // (Named rootBoth, not root: root is this file's handle on the page's
  // window, and a function called root hid it, so boards found no engine.)
  function rootBoth(eq, id) {
    if (eq.expression) { return fail(NO_EQUALS); }
    if (!eq.positive) { return fail('A square root here needs \u00b1; not on this board.'); }
    var found = find(eq, id);
    if (!found) { return fail('That piece is not in the equation.'); }
    if (found.group || found.product) { return fail(INSIDE); }
    var t = found.term, letter = isTerm(t) ? onlyLetter(t) : null;
    if (held(t)) { return multiplyFirst(t); }
    if (!letter || t.l[letter] !== 2) { return fail('Only a square, like c\u00b2, can be square rooted.'); }
    if (eq[found.side].length !== 1) { return fail('Get the square on its own first.'); }
    if (eq.subject === letter) { return rootSide(eq, found); }
    var front = squareRoot(t.n, t.d);
    if (!front) { return fail('The number in front of ' + lettersText(t) + ' is not a square.'); }
    var theirs = eq[found.other];
    if (theirs.length !== 1 || !isTerm(theirs[0]) || hasLetters(theirs[0])) {
      return fail('Make the other side one number first.');
    }
    var other = theirs[0];
    var back = squareRoot(other.n, other.d);
    if (!back) { return fail(numberText(other.n, other.d) + ' is not a square number.'); }
    var out = copy(eq);
    var working = {};
    working[id] = '\\sqrt{' + monoTex(t) + '}';
    working[other.id] = '\\sqrt{' + numberTex(other.n, other.d) + '}';
    out[found.side] = [termOf(id, {n: front.n, d: front.d, l: single(letter)})];
    out[found.other] = [termOf(other.id, number(back.n, back.d))];
    return done(out, '\u221a both sides', 'take the square root of both sides',
                {rooted: [id, other.id]}, working);
  }

  // A subject board: the subject squared alone, the other side anything
  // free of it, becomes the subject = the root of that side (2026-12-04,
  // changing the subject): r\u00b2 = A/\u03c0 -> r = \u221a(A/\u03c0).
  function rootSide(eq, found) {
    var t = found.term;
    if (t.n !== 1 || t.d !== 1) { return fail('Get ' + lettersText(t) + ' on its own first: nothing in front of it.'); }
    var theirs = eq[found.other];
    if (!theirs.length || !theirs.every(isTerm)) { return fail('Tidy the other side into terms first.'); }
    if (theirs.some(function (u) { return holds(u, eq.subject); })) {
      return fail(eq.subject + ' is on both sides: gather it first.');
    }
    if (firstHeld(theirs)) { return multiplyFirst(firstHeld(theirs)); }
    var out = copy(eq);
    out[found.side] = [termOf(t.id, {n: 1, d: 1, l: single(eq.subject)})];
    var root = {id: out.next++, kind: 'group', k: number(1, 1), terms: out[found.other], root: true};
    out[found.other] = [root];
    return done(out, '\u221a both sides', 'take the square root of both sides',
                {rooted: [t.id], gathered: [root.id]});
  }

  // Square both sides: a square root alone on its side (nothing in front)
  // gives up what is inside; the other side squares: one term squares its
  // number and letters (T/2\u03c0 -> T\u00b2/4\u03c0\u00b2), several become a
  // bracket squared, a pair to expand.
  function squareBoth(eq, id) {
    if (eq.expression) { return fail(NO_EQUALS); }
    var found = find(eq, id);
    if (!found || found.group || found.product) { return fail('Pick the square root.'); }
    var item = found.term;
    if (!isGroup(item) || !item.root) { return fail('Only a square root is freed by squaring.'); }
    if (eq[found.side].length !== 1) { return fail('Get the square root on its own first.'); }
    if (!isUnit(item.k)) { return fail('Get the square root on its own first: divide by ' + monoText(absolute(item.k)) + '.'); }
    var theirs = eq[found.other];
    if (!theirs.length) { return fail('The other side is empty.'); }
    if (firstHeld(theirs)) { return multiplyFirst(firstHeld(theirs)); }
    var out = copy(eq);
    out[found.side] = find(out, id).term.terms;
    var other = out[found.other];
    if (other.length === 1 && isTerm(other[0])) {
      var u = other[0];
      var squared = {n: u.n * u.n, d: u.d * u.d, l: {}};
      letterNames(u.l).forEach(function (v) { squared.l[v] = u.l[v] * 2; });
      out[found.other] = [termOf(u.id, squared)];
    } else if (other.length === 1 && isGroup(other[0]) && other[0].root && isUnit(other[0].k)) {
      out[found.other] = other[0].terms;
    } else if (other.every(isTerm)) {
      var copied = other.map(function (v) { return termOf(out.next++, v); });
      out[found.other] = [{id: out.next++, kind: 'product', kn: 1, kd: 1,
                           factors: [{id: out.next++, kind: 'group', k: number(1, 1), terms: other},
                                     {id: out.next++, kind: 'group', k: number(1, 1), terms: copied}]}];
    } else {
      return fail('Tidy the other side into terms first.');
    }
    return done(out, '( )\u00b2 both sides', 'square both sides', {unwrapped: [id]});
  }

  // --- Quadratics (2026-12-04, phase 1: factorising by trying pairs) --------
  //
  // A board is a quadratic = 0 when one side is nothing but 0 and the other
  // is ax\u00b2 + bx + c in one letter, collected, no brackets or fractions.
  // The board then offers Factorise: the factor pairs of c as chips, each
  // tried into (x + p)(x + q) and expanded to check. Once factorised, split
  // (zero) gives each bracket = 0 as its own equation (eq.or), solved apart.

  function zeroSide(items) {
    return !items.length || (items.length === 1 && isTerm(items[0]) && items[0].n === 0);
  }

  // {a, b, c, v, side} when the board is a quadratic = 0, else null.
  function quadraticZero(eq) {
    if (eq.expression || eq.or) { return null; }
    var sides = [['left', 'right'], ['right', 'left']];
    for (var i = 0; i < 2; i++) {
      var mine = eq[sides[i][0]], theirs = eq[sides[i][1]];
      if (!zeroSide(theirs) || !mine.length || !mine.every(isTerm) || firstHeld(mine)) { continue; }
      var q = quadratic(mine);
      if (q && q[2]) { return {a: q[2], b: q[1], c: q[0], v: q.v, side: sides[i][0]}; }
    }
    return null;
  }

  // Every factor pair of c, each once, smaller first: 6 -> [1, 6], [2, 3],
  // [-6, -1], [-3, -2]; -6 -> [-6, 1], [-3, 2], [-2, 3], [-1, 6]. None for 0.
  function factorPairs(c) {
    var out = [], seen = {};
    for (var d = 1; d <= Math.abs(c); d++) {
      if (c % d) { continue; }
      [[d, c / d], [-d, -c / d]].forEach(function (pq) {
        var pair = pq[0] <= pq[1] ? pq : [pq[1], pq[0]];
        var key = pair.join(',');
        if (!seen[key]) { seen[key] = true; out.push(pair); }
      });
    }
    return out.sort(function (x, y) { return x[0] - y[0]; });
  }

  // x^2 + bx + c as text for the check: x\u00b2 + 6x + 8.
  function quadraticTex(v, b, c) {
    var bits = [v + '^{2}'];
    if (b) { bits.push((b < 0 ? '- ' : '+ ') + (Math.abs(b) === 1 ? '' : String(Math.abs(b))) + v); }
    if (c) { bits.push((c < 0 ? '- ' : '+ ') + String(Math.abs(c))); }
    return bits.join(' ');
  }

  function bracketOf(v, p) {
    return '(' + v + ' ' + (p < 0 ? MINUS + ' ' + (-p) : '+ ' + p) + ')';
  }

  // Try (x + p)(x + q) against x\u00b2 + bx + c = 0. A match becomes the
  // board's line; a miss is refused with what the pair expands to
  // (tried: {tex, b, c}) so the board can show it beside the target.
  function tryPair(eq, p, q) {
    var quad = quadraticZero(eq);
    if (!quad) { return fail('Get a quadratic = 0 first: everything on one side.'); }
    if (quad.a !== 1) { return fail('With a number in front of ' + quad.v + '\u00b2, split the middle term instead.'); }
    var b = p + q, c = p * q;
    var made = quadraticTex(quad.v, b, c);
    var words = bracketOf(quad.v, p) + bracketOf(quad.v, q);
    if (b !== quad.b || c !== quad.c) {
      var why = c !== quad.c ? byText(p, 1) + ' \u00d7 ' + byText(q, 1) + ' = ' + byText(c, 1) + ', not ' + byText(quad.c, 1)
                             : 'the middle is ' + byText(b, 1) + quad.v + ', not ' + byText(quad.b, 1) + quad.v;
      var refused = fail(words + ' makes ' + made.replace(/\^\{2\}/g, '\u00b2').replace(/-/g, MINUS) + ': ' + why + '.');
      refused.tried = {tex: made, b: b, c: c, middle: b !== quad.b, end: c !== quad.c};
      return refused;
    }
    var out = copy(eq);
    var olds = out[quad.side].map(function (t) { return t.id; });
    function factor(n) {
      var terms = [termOf(out.next++, {n: 1, d: 1, l: single(quad.v)})];
      if (n) { terms.push(termOf(out.next++, number(n, 1))); }
      return {id: out.next++, kind: 'group', k: number(1, 1), terms: terms};
    }
    var product = {id: out.next++, kind: 'product', kn: 1, kd: 1, factors: [factor(p), factor(q)]};
    out[quad.side] = [product];
    return done(out, words, 'factorise: ' + words, {gathered: [product.id],
                spread: olds.map(function (id) { return [id, [product.id]]; }), tried: {tex: made}});
  }

  // A product (or x(x + 5)) = 0: each bracket = 0, as two equations of their
  // own (eq.or) that the board solves apart.
  function zeroEach(eq) {
    if (eq.expression || eq.or) { return fail('There is nothing to split.'); }
    var sides = [['left', 'right'], ['right', 'left']];
    for (var i = 0; i < 2; i++) {
      var mine = eq[sides[i][0]], theirs = eq[sides[i][1]];
      if (mine.length !== 1 || !zeroSide(theirs)) { continue; }
      var item = mine[0], parts = null;
      if (isProduct(item)) { parts = item.factors.map(function (f) { return f.terms; }); }
      else if (isGroup(item) && !item.under && !item.root && !hasBottom(item.k) && hasLetters(item.k)) {
        parts = [[{id: 0, n: 1, d: 1, l: copyLetters(item.k.l)}], item.terms];
      }
      if (!parts) { continue; }
      var out = copy(eq);
      out.or = parts.map(function (terms) {
        var next = 1;
        var left = terms.map(function (t) { return termOf(next++, {n: t.n, d: t.d, l: t.l}); });
        var right = [termOf(next++, number(0, 1))];
        return {left: left, right: right, next: next, expression: false, goal: null, subject: null,
                tagLetters: eq.tagLetters, positive: false, names: eq.names, values: eq.values, simplest: false};
      });
      return done(out, 'each bracket = 0', 'one bracket or the other is 0', {});
    }
    return fail('Split works on brackets multiplied together = 0.');
  }

  // Simplify sqrt(n) for n >= 0 into {k, r} where sqrt(n) = k * sqrt(r).
  function simplifySurd(n) {
    if (n <= 0) { return {k: 0, r: 0}; }
    var k = 1, r = n;
    for (var d = 2; d * d <= r; d++) {
      while (r % (d * d) === 0) { k *= d; r /= d * d; }
    }
    return {k: k, r: r};
  }

  function reduceFrac(n, d) {
    var f = normal(n, d);
    if (f.n === 0) { return {n: 0, d: 1}; }
    var g = gcd(f.n, f.d);
    return {n: f.n / g, d: f.d / g};
  }

  function fracTex(n, d) {
    var f = reduceFrac(n, d);
    if (f.d === 1) { return String(f.n); }
    var sign = f.n < 0 ? '-' : '';
    return sign + '\\frac{' + Math.abs(f.n) + '}{' + f.d + '}';
  }

  function fracText(n, d) {
    var f = reduceFrac(n, d);
    return f.d === 1 ? String(f.n) : f.n + '/' + f.d;
  }

  function surdTermTex(k, r) {
    return (k === 1 ? '' : String(k)) + '\\sqrt{' + r + '}';
  }

  function surdRootTex(num, k, r, den, sign) {
    if (den < 0) { num = -num; den = -den; sign = -sign; }
    var g = gcd(gcd(Math.abs(num), Math.abs(k)), Math.abs(den));
    num /= g; k /= g; den /= g;
    var sOp = sign >= 0 ? ' + ' : ' - ';
    var top;
    if (num === 0) {
      top = (sign < 0 ? '-' : '') + surdTermTex(k, r);
    } else {
      top = num + sOp + surdTermTex(k, r);
    }
    return den === 1 ? top : '\\frac{' + top + '}{' + den + '}';
  }

  function dec2(val) {
    var s = Number(val).toFixed(2);
    return s === '-0.00' ? '0.00' : s;
  }

  // Quadratic formula breakdown for ax^2 + bx + c = 0.
  // Returns intermediate arithmetic values, simplified surd, exact & 2 d.p. roots.
  function quadraticFormula(a, b, c) {
    var negB = -b;
    var b2 = b * b;
    var fourAC = 4 * a * c;
    var disc = b2 - fourAC;
    var den = 2 * a;
    var out = {
      a: a, b: b, c: c,
      negB: negB, b2: b2, fourAC: fourAC, disc: disc, den: den,
      noReal: disc < 0, repeated: disc === 0, rational: false,
      surd: null, roots: []
    };
    if (disc < 0) { return out; }
    var s = simplifySurd(disc);
    out.surd = s;
    if (disc === 0) {
      out.rational = true;
      var f0 = reduceFrac(negB, den);
      out.roots = [{
        sign: '+', tex: fracTex(f0.n, f0.d), value: fracText(f0.n, f0.d),
        dec: dec2(f0.n / f0.d), exact: true
      }];
      return out;
    }
    if (s.r === 1) {
      out.rational = true;
      var f1 = reduceFrac(negB + s.k, den);
      var f2 = reduceFrac(negB - s.k, den);
      out.roots = [
        {sign: '+', tex: fracTex(f1.n, f1.d), value: fracText(f1.n, f1.d), dec: dec2(f1.n / f1.d), exact: true},
        {sign: '-', tex: fracTex(f2.n, f2.d), value: fracText(f2.n, f2.d), dec: dec2(f2.n / f2.d), exact: true}
      ];
      return out;
    }
    var rt = Math.sqrt(disc);
    out.roots = [
      {sign: '+', tex: surdRootTex(negB, s.k, s.r, den, 1), value: dec2((negB + rt) / den), dec: dec2((negB + rt) / den), exact: false},
      {sign: '-', tex: surdRootTex(negB, s.k, s.r, den, -1), value: dec2((negB - rt) / den), dec: dec2((negB - rt) / den), exact: false}
    ];
    return out;
  }

  // The answers of a split board, once every part is solved: x = -2 or x = -3.
  function solvedOr(parts) {
    var answers = parts.map(solved);
    if (answers.some(function (a) { return !a || a.flipped; })) { return null; }
    return {letter: answers[0].letter, value: answers.map(function (a) { return a.value; }).join(' or '),
            tex: answers.map(function (a) { return a.tex; }).join('\\quad\\text{or}\\quad '), answers: answers};
  }

  // --- What can be done -----------------------------------------------------

  // Does a term inside a bracket have a move of its own there: a like term
  // to collect, or an inside that factorises (2(x\u00b2 + 4x + 3))? The
  // board lifts the term itself when it does, else the bracket alone.
  function insideMoves(eq, id) {
    var found = find(eq, id);
    if (!found || !found.group || found.product) { return false; }
    var likeInside = found.group.terms.some(function (t) { return t.id !== id && like(t, found.term); });
    return likeInside || factoriseInside(eq, found.group.id).ok;
  }

  // Every valid move for one item, as {kind, args, label}: the pills the
  // board offers when an item is selected. Only valid moves are listed.
  function available(eq, id) {
    var found = find(eq, id);
    if (!found) { return []; }
    var item = found.term;
    var moves = [];
    function offer(move, label) {
      var result = play(eq, move);
      if (result.ok) { moves.push({kind: move.kind, args: move.args, label: label || result.label}); }
    }
    offer({kind: 'across', args: [id]});
    if (isTerm(item)) {
      found.list.forEach(function (other) {
        if (other.id !== id && like(other, item)) { offer({kind: 'collect', args: [id, other.id]}); }
      });
    }
    if (held(item)) {
      item.h.forEach(function (f, i) { if ((f.p || 1) > 1) { offer({kind: 'power', args: [id, i + 1]}); } });
      offer({kind: 'multiply', args: [id]});
      item.h.forEach(function (f, i) { offer({kind: 'divide', args: [id, 'held:' + (i + 1)]}); });
    }
    if (isTerm(item)) {
      offer({kind: 'divide', args: [id, 'top']});
      offer({kind: 'divide', args: [id, 'bottom']});
    } else {
      offer({kind: 'divide', args: [id]});
      if (isGroup(item) && !item.under) { offer({kind: 'divide', args: [id, 'bracket']}); }
      if (isGroup(item) && !item.under && hasBottom(item.k)) {
        offer({kind: 'divide', args: [id, 'factor']});
        offer({kind: 'divide', args: [id, 'front']}, 'the front across');
        offer({kind: 'expand', args: [id, 'front']}, 'the front in');
      }
    }
    // Expanding is offered from anywhere in a bracket: its factor, its
    // parentheses, or a term inside it.
    var bracket = found.product ? found.product.id : found.group ? found.group.id
                : !isTerm(item) ? id : null;
    if (bracket !== null) { offer({kind: 'expand', args: [bracket]}); }
    if (found.product && !isTerm(item)) {
      offer({kind: 'split', args: [found.product.id, id]});
    }
    if (isProduct(item)) {
      item.factors.forEach(function (f, i) {
        offer({kind: 'absorb', args: [id, f.id]}, monoText(number(item.kn, item.kd)) +
              ' into ' + (i ? '2nd' : '1st'));
      });
    }
    if (reducible(item)) { offer({kind: 'simplify', args: [id]}); }
    if (isTerm(item) && !found.group && !found.product && item.n < 0) { offer({kind: 'minus', args: [id]}); }
    if (eq.positive && isTerm(item) && !found.group && !found.product) { offer({kind: 'root', args: [id]}); }
    if (isGroup(item) && item.root && !found.group && !found.product) { offer({kind: 'square', args: [id]}); }
    if (!found.group && !found.product && isTerm(item)) {
      offer({kind: 'factorise', args: [found.side]});
    }
    if (isGroup(item) && !found.product) { offer({kind: 'factorise', args: [id]}); }
    if (found.group && !found.product) { offer({kind: 'factorise', args: [found.group.id]}); }
    return moves;
  }

  function play(eq, move) {
    var fns = {across: across, collect: collect, divide: divide, expand: expand, split: split,
               absorb: absorb,
               factorise: factorise, simplify: simplify, swap: swap, reorder: reorder,
               substitute: substitute, root: rootBoth, name: nameLetter, multiply: multiply,
               power: powerOut, minus: minus, square: squareBoth, pair: tryPair, zero: zeroEach};
    return fns[move.kind].apply(null, [eq].concat(move.args || []));
  }

  // The answer once a letter stands alone and the other side is one number
  // in its simplest form. On a subject board: once the subject stands alone
  // and the other side is free of it, with nothing left to simplify (the
  // value is then that side as text: (v - u)/a). Otherwise null.
  function solved(eq) {
    if (eq.expression) { return null; }
    var sides = [['left', 'right'], ['right', 'left']];
    for (var i = 0; i < 2; i++) {
      var mine = eq[sides[i][0]], theirs = eq[sides[i][1]];
      var letterAlone = mine.length === 1 && isTerm(mine[0]) && degree(mine[0]) === 1 &&
                        isOne(mine[0]) && !hasBottom(mine[0]);
      if (!letterAlone) { continue; }
      var letter = onlyLetter(mine[0]);
      if (eq.subject) {
        var free = theirs.length > 0 && theirs.every(function (t) {
          return !holds(t, eq.subject) && !reducible(t) && !firstHeld([t]);
        }) && (!eq.simplest || simplest(theirs));
        if (letter === eq.subject && free) {
          return {letter: letter, value: sideText(theirs), flipped: i === 1,
                  tex: answerTex(eq, letter, theirs)};
        }
        continue;
      }
      var numberAlone = theirs.length === 0 ||
          (theirs.length === 1 && isTerm(theirs[0]) && onlyConstants(eq, theirs[0]) &&
           !reducible(theirs[0]) && !held(theirs[0]));
      if (numberAlone) {
        var value = !theirs.length ? '0' :
            hasLetters(theirs[0]) ? sideText(theirs) : numberText(theirs[0].n, theirs[0].d);
        return {letter: letter, value: value, flipped: i === 1, tex: answerTex(eq, letter, theirs)};
      }
    }
    return null;
  }

  // Worked right out (eq.simplest, a working-out board: s = 25 - x - (x + 2)
  // is done at s = 23 - 2x): no brackets left and no two like terms.
  function simplest(items) {
    return items.every(function (t, i) {
      return isTerm(t) && items.every(function (u, j) { return j <= i || !like(t, u); });
    });
  }

  // A number, or a number times constants: letters named {constant: true},
  // such as \u03c0 (touchmaths shapes: 36\u03c0 is an answer, in terms of \u03c0).
  function onlyConstants(eq, t) {
    return letterNames(t.l || {}).every(function (name) {
      return !t.l[name] || !!(eq.names && eq.names[name] && eq.names[name].constant);
    });
  }

  // TeX for an answer, letter = what it equals, with the touch tags taken
  // off (letter tags stay, so a board colouring letters colours it too).
  function answerTex(eq, letter, items) {
    var ctx = {working: {}, subject: null, tagging: !!eq.tagLetters, naming: eq.names || null};
    var body = items.length ? sideTex(items, 'right', ctx) : '0';
    return (letterTex(letter, ctx) + ' = ' + body).replace(/\\htmlData\{(?!v=)[^}]*\}/g, '');
  }

  // For an expression: the words for its goal once reached, else null.
  //   expand     no brackets, no like terms, no fractions to simplify
  //   simplify   the same, for an expression that starts without brackets
  //   factorise  no common factor or quadratic left to take apart
  var FINISHED = {expand: 'Expanded and simplified', simplify: 'Simplified'};

  function finished(eq) {
    if (!eq.expression || !eq.goal) { return null; }
    var items = eq.left;
    if (FINISHED[eq.goal]) {
      var plain = items.every(function (t) { return isTerm(t) && !reducible(t); });
      return plain && !hasLikeTerms(items) ? FINISHED[eq.goal] : null;
    }
    if (items.length !== 1 || isTerm(items[0])) { return null; }
    var inner = isGroup(items[0]) ? items[0].terms : null;
    if (inner) {
      var q = quadratic(inner);
      var g = inner.reduce(function (acc, t) { return isTerm(t) ? gcd(acc, t.n) : acc; }, 0);
      // A letter in every term inside can still come out: 3(2ab + a).
      var letterLeft = inner.every(isTerm) && letterNames(inner[0].l).some(function (v) {
        return inner.every(function (t) { return t.l[v]; });
      });
      if (g > 1 || letterLeft || (q && twoBrackets(q[2], q[1], q[0]))) { return null; }
    }
    return 'Fully factorised';
  }

  // --- TeX ------------------------------------------------------------------

  // KaTeX for the board. Every item carries data-t (its id) and data-f
  // (its family: letters and powers like x1, a2 or a1b1, n for numbers,
  // g for brackets) so the board
  // can touch, colour and animate it. The number in front of a letter
  // carries data-c, and a bracket's factor carries data-k, so each can be
  // dragged alone. working (optional) maps an id to TeX shown in place of
  // that term's body for a moment: 27/9 as 9 x 3 over 9 x 1, 3 x 4.
  function numberTex(size, d) {
    return d === 1 ? String(size) : '\\frac{' + size + '}{' + d + '}';
  }

  // A letter as TeX: drawn as its named form (S as \sin 30^\circ) when
  // ctx.naming holds it, and wrapped in data-v when ctx.tagging is set so
  // the board can colour letters one by one.
  function letterTex(v, ctx) {
    var naming = ctx && ctx.naming;
    var shown = naming && naming[v] ? '{' + naming[v].tex + '}' : v;
    return ctx && ctx.tagging ? '\\htmlData{v=' + v + '}{' + shown + '}' : shown;
  }

  // Letters (a map of positive powers) as TeX: ab, x^{2}y.
  function powersTex(l, ctx) {
    return letterNames(l).map(function (v) {
      return l[v] === 1 ? letterTex(v, ctx) : letterTex(v, ctx) + '^{' + l[v] + '}';
    }).join('');
  }

  // The letters of a monomial on top (positive powers).
  function lettersTex(m, ctx) { return powersTex(topLetters(m), ctx); }

  // The top and bottom of a monomial without its sign: 2x/3 is
  // {top: '2x', bottom: '3'}; v/a is {top: 'v', bottom: 'a'}; bottom is ''
  // when nothing is underneath.
  function partsTex(m, ctx) {
    var size = Math.abs(m.n);
    var upper = lettersTex(m, ctx);
    return {top: (size === 1 && upper ? '' : String(size)) + upper,
            bottom: (m.d > 1 ? String(m.d) : '') + powersTex(bottomLetters(m), ctx)};
  }

  // A monomial without its sign, untagged.
  function monoTex(m, ctx) {
    if (hasBottom(m)) {
      var parts = partsTex(m, ctx);
      return '\\frac{' + parts.top + '}{' + parts.bottom + '}';
    }
    var letters = lettersTex(m, ctx);
    var size = Math.abs(m.n);
    if (!letters) { return numberTex(size, m.d); }
    return (size === m.d ? '' : numberTex(size, m.d)) + letters;
  }

  // signId (optional): the term's id, on a term outside brackets. Its minus
  // is then tagged data-s, so it can be grabbed and taken out as -1.
  function signTex(negative, index, signId) {
    var dash = negative && signId ? '\\htmlData{s=' + signId + '}{-}' : '-';
    if (index === 0) { return negative ? dash : ''; }
    return negative ? '\\:' + dash + '\\:' : '\\:+\\:';
  }

  // ctx carries working (see above) and the board's subject. A term is
  // written as its coefficient followed by its letters (3 then x), over
  // what is underneath when there is something (x/3, v/a). The coefficient
  // is tagged data-c and what is underneath data-u, so each can be dragged
  // alone: across = the first divides both sides by it, the second
  // multiplies both sides by it. On a subject board everything on top but
  // the subject is the coefficient, and letters keep their alphabetical
  // places: at with subject a tags the t after it.
  function termTex(t, index, ctx, top) {
    var sign = signTex(t.n < 0, index, top && !ctx.working[t.id] ? t.id : null);
    if (ctx.working[t.id]) {
      // Working is TeX, or {negative, tex} when the sign shown is the old
      // one (a number going in can change the sign: 2 x (-3)).
      var shown = ctx.working[t.id];
      var body = typeof shown === 'string' ? sign + shown : signTex(shown.negative, index) + shown.tex;
      return '\\htmlData{t=' + t.id + ', f=' + family(t) + '}{' + body + '}';
    }
    if (held(t)) { return heldTex(t, sign, index, ctx); }
    if (!hasLetters(t)) {
      // A fraction's bottom is a piece too (data-u): 540/10, drag the 10 across.
      var shownNumber = t.d === 1 ? String(Math.abs(t.n))
                                  : '\\frac{' + Math.abs(t.n) + '}{\\htmlData{u=' + t.id + '}{' + t.d + '}}';
      return '\\htmlData{t=' + t.id + ', f=n}{' + sign + shownNumber + '}';
    }
    var tag = '\\htmlData{c=' + t.id + '}{';
    var subject = ctx.subject && t.l[ctx.subject] > 0 ? ctx.subject : null;
    // The top: tagged coefficient runs around the letters that stay.
    var size = Math.abs(t.n) === 1 ? '' : String(Math.abs(t.n));
    var first = size, stay = '', rest = '';
    if (subject) {
      var before = {}, after = {}, only = {};
      letterNames(topLetters(t)).forEach(function (v) {
        if (v === subject) { only[v] = t.l[v]; } else { (v < subject ? before : after)[v] = t.l[v]; }
      });
      first = size + powersTex(before, ctx);
      stay = powersTex(only, ctx);
      rest = powersTex(after, ctx);
    } else {
      stay = lettersTex(t, ctx);
    }
    var bottom = (t.d > 1 ? '\\htmlClass{ak-num}{' + t.d + '}' : '') + powersTex(bottomLetters(t), ctx);   // the number underneath in number colour
    var inner;
    if (bottom) {
      var top = (first ? tag + first + '}' : '') + stay + (rest ? tag + rest + '}' : '');
      inner = sign + '\\frac{' + top + '}{\\htmlData{u=' + t.id + '}{' + bottom + '}}';
    } else if (first) {
      // A leading minus belongs to the coefficient.
      inner = (index === 0 ? tag + sign + first + '}' : sign + tag + first + '}') + stay +
              (rest ? tag + rest + '}' : '');
    } else {
      inner = sign + stay + (rest ? tag + rest + '}' : '');
    }
    return '\\htmlData{t=' + t.id + ', f=' + family(t) + '}{' + inner + '}';
  }

  // A term holding numbers to multiply: 2 \u00d7 3w, -2 \u00d7 16 \u00d7 10 \u00d7 \u00bd ab,
  // 16\u00b2, (8 \u00d7 3)/2 over a fraction line. The coefficient is data-c
  // (index 0), each held number data-m (its term) with data-mi (its index),
  // and each \u00d7 data-mx (the index of the number after it): a tap on a
  // \u00d7 multiplies its two neighbours, a number dragged onto another
  // multiplies them, a number dragged across = divides both sides by it.
  function heldTex(t, sign, index, ctx) {
    var parts = [];
    var size = Math.abs(t.n);
    var before = null;          // the index of the number written last
    // Each \u00d7 carries the two numbers either side of it (ma, mi): a -1
    // taken out of a minus is written first, out of index order.
    displayOrder(t).forEach(function (i) {
      var body;
      if (i === 0) {
        if (size === 1 && hasLetters(t)) { return; }   // 1 before letters is not written
        body = '\\htmlData{c=' + t.id + '}{' + String(size) + '}';
      } else {
        var f = t.h[i - 1];
        body = numberTex(Math.abs(f.n), f.d);
        if (f.n < 0) { body = '(-' + body + ')'; }
        if ((f.p || 1) > 1) { body = (f.d > 1 ? '\\left(' + body + '\\right)' : body) + '^{' + f.p + '}'; }
        if (ctx && ctx.tagging && f.v) { body = '\\htmlData{v=' + f.v + '}{' + body + '}'; }
        body = '\\htmlData{m=' + t.id + ', mi=' + i + '}{' + body + '}';
      }
      if (before !== null) { parts.push('\\htmlData{mx=' + t.id + ', ma=' + before + ', mi=' + i + '}{\\times}'); }
      parts.push(body);
      before = i;
    });
    var letters = lettersTex(t, ctx);
    // Letters follow their number (2 x 3w); with no number of their own in
    // front they are a factor too: 3 x x, (-1) x x.
    var joinLetters = size === 1 && t.d === 1 ? '\\times ' : '\\,';
    var top = parts.join('') + (letters ? joinLetters + letters : '');
    var bottom = (t.d > 1 ? '\\htmlClass{ak-num}{' + t.d + '}' : '') + powersTex(bottomLetters(t), ctx);   // the number underneath in number colour
    var inner = bottom ? '\\frac{' + top + '}{\\htmlData{u=' + t.id + '}{' + bottom + '}}' : top;
    return '\\htmlData{t=' + t.id + ', f=' + family(t) + '}{' + sign + inner + '}';
  }

  // A bracket's factor, tagged data-k so it can be dragged alone. A number
  // factor (the 3 of 3(x + 4)) takes the number colour (ak-num), its leading
  // minus with it: the bracket around it is drawn in the text colour
  // (touchmaths, 2026-12-04).
  function factorTex(id, negative, index, body, isNumber) {
    var sign = signTex(negative, index);
    var shown = index === 0 ? sign + body : body;
    if (isNumber && body) { shown = '\\htmlClass{ak-num}{' + shown + '}'; }
    return index === 0 ? '\\htmlData{k=' + id + '}{' + shown + '}'
                       : sign + '\\htmlData{k=' + id + '}{' + shown + '}';
  }

  // A bracket and its terms. tagged: the bracket itself carries data-b (its
  // group's id), so it can be lifted alone, without its factor: the (x + 1)
  // of a(x + 1).
  function bracketTex(group, ctx, tagged) {
    var tex = '\\left(' + group.terms.map(function (t, j) { return termTex(t, j, ctx); }).join('') +
              '\\right)';
    return tagged ? '\\htmlData{b=' + group.id + '}{' + tex + '}' : tex;
  }

  // A number in front of a bracket (no letters) in the number colour.
  function numbered(tex, m) {
    return isEmpty(topLetters(m)) ? '\\htmlClass{ak-num}{' + tex + '}' : tex;
  }

  function groupTex(group, index, ctx) {
    if (group.under) {
      // (d - b)/(a - c): the bottom bracket is the group's factor (drag it
      // across to multiply both sides by it). Its terms are not pieces of
      // their own, so their touch data is left off.
      var inside = group.terms.map(function (t, j) { return termTex(t, j, ctx); }).join('');
      var plain = Math.abs(group.k.n) === group.k.d && isEmpty(group.k.l);
      var over = plain ? inside : numbered(monoTex(absolute(group.k), ctx), group.k) + '\\left(' + inside + '\\right)';
      // The bracket underneath is one piece (the group's factor): its terms
      // keep their colours (f, v) but not their touch (t, s).
      var bottom = bracketTex({terms: group.under}, ctx).replace(/\\htmlData\{t=\d+, (f=[^}]*)\}/g, '\\htmlData{$1}')
                                                        .replace(/\\htmlData\{s=\d+\}/g, '');
      return '\\htmlData{t=' + group.id + ', f=g}{' + signTex(group.k.n < 0, index) +
             '\\frac{' + over + '}{\\htmlData{k=' + group.id + '}{' + bottom + '}}}';
    }
    if (hasBottom(group.k)) {
      // (x + 5)/2, (v - u)/a, a(x + 2)/x: the bracket over its bottom,
      // written as a fraction with the bottom as the bracket's factor (drag
      // it across to multiply both sides, or into the top to share it out).
      var terms = group.terms.map(function (t, j) { return termTex(t, j, ctx); }).join('');
      var front = {n: Math.abs(group.k.n), d: 1, l: topLetters(group.k)};
      var top = front.n === 1 && isEmpty(front.l) ? terms
                : '\\htmlData{kf=' + group.id + '}{' + numbered(monoTex(front, ctx), front) + '}' +
                  '\\left(' + terms + '\\right)';
      var under = partsTex(group.k, ctx).bottom;
      if (isEmpty(bottomLetters(group.k))) { under = '\\htmlClass{ak-num}{' + under + '}'; }
      return '\\htmlData{t=' + group.id + ', f=g}{' + signTex(group.k.n < 0, index) +
             '\\frac{' + top + '}{\\htmlData{k=' + group.id + '}{' + under + '}}}';
    }
    if (group.root) {
      // 2\u03c0\u221a(l/g): the factor in front (its own piece, data-k), then the
      // root over the terms, which stay pieces of their own.
      var inner = group.terms.map(function (t, j) { return termTex(t, j, ctx); }).join('');
      var plainRoot = Math.abs(group.k.n) === group.k.d && isEmpty(group.k.l);
      var front = plainRoot ? '' : numbered(monoTex(absolute(group.k), ctx), group.k);
      return '\\htmlData{t=' + group.id + ', f=g}{' + factorTex(group.id, group.k.n < 0, index, front, false) +
             '\\htmlData{b=' + group.id + '}{\\sqrt{' + inner + '}}}';
    }
    // -(x + 2), not -1(x + 2): a factor of 1 or -1 is only its sign.
    var unit = Math.abs(group.k.n) === group.k.d && isEmpty(group.k.l);
    var body = unit ? '' : monoTex(absolute(group.k), ctx);
    return '\\htmlData{t=' + group.id + ', f=g}{' + factorTex(group.id, group.k.n < 0, index, body, isEmpty(group.k.l)) +
           bracketTex(group, ctx, true) + '}';
  }

  function productTex(product, index, ctx) {
    var size = Math.abs(product.kn);
    var body = size === product.kd ? '' : numberTex(size, product.kd);
    var factors = product.factors.map(function (f) {
      return '\\htmlData{t=' + f.id + ', f=g}{' + bracketTex(f, ctx) + '}';
    }).join('');
    return '\\htmlData{t=' + product.id + ', f=g}{' +
           factorTex(product.id, product.kn < 0, index, body, true) + factors + '}';
  }

  function sideTex(items, sideName, ctx) {
    var parts = items.map(function (t, index) {
      if (isGroup(t)) { return groupTex(t, index, ctx); }
      if (isProduct(t)) { return productTex(t, index, ctx); }
      return termTex(t, index, ctx, true);
    });
    var body = parts.length ? parts.join('') : '0';
    return '\\htmlData{side=' + sideName + '}{' + body + '}';
  }

  function tex(eq, working) {
    var ctx = {working: working || {}, subject: eq.subject,
               tagging: !!eq.tagLetters, naming: eq.names || null};
    if (eq.expression) { return sideTex(eq.left, 'left', ctx); }
    return sideTex(eq.left, 'left', ctx) + '\\htmlData{eq=1}{\\;=\\;}' +
           sideTex(eq.right, 'right', ctx);
  }

  // Plain TeX for the written trail: no touch data.
  function plainTex(eq) {
    return tex(eq).replace(/\\htmlData\{[^}]*\}/g, '');
  }

  // The steps of simplifying one fraction, as working for tex():
  // 27/9 -> (9 x 3)/(9 x 1) -> the 9s struck out -> 3/1 on its own. When
  // what is left is over 1 the last step is tagged for the board to merge
  // (2026-12-04: 9/1 snapping to 9 was jarring): the 1 and the line
  // fade as the top comes down (board.css .ak-merging). Null when it cannot.
  function cancelSteps(eq, id) {
    var found = find(eq, id);
    if (!found || !isTerm(found.term) || !reducible(found.term)) { return null; }
    var t = found.term;
    var size = Math.abs(t.n);
    var g = gcd(size, t.d);
    var top = size / g, bottom = t.d / g;
    function factored(cancelled) {
      var common = cancelled ? '\\textcolor{' + CANCEL_COLOUR + '}{\\cancel{' + g + '}}' : String(g);
      return '\\frac{' + common + '\\times ' + top + '}{' + common + '\\times ' + bottom + '}' +
             lettersTex(t);
    }
    var left = bottom === 1
      ? '\\htmlClass{ak-merge}{\\frac{\\htmlClass{ak-top}{' + top + '}}{\\htmlClass{ak-one}{1}}}'
      : '\\frac{' + top + '}{' + bottom + '}';
    var steps = [{}, {}, {}];
    steps[0][id] = factored(false);
    steps[1][id] = factored(true);
    steps[2][id] = left + lettersTex(t);
    steps.merge = bottom === 1;      // the board merges 3/1 into 3
    return steps;
  }

  var Engine = {
    gcd: gcd, make: make, copy: copy, find: find,
    isGroup: isGroup, isProduct: isProduct, isTerm: isTerm,
    like: like, family: family, degree: degree, hasLetters: hasLetters,
    across: across, collect: collect, divide: divide, expand: expand, split: split, absorb: absorb,
    factorise: factorise, simplify: simplify, swap: swap, reorder: reorder, substitute: substitute, root: rootBoth, name: nameLetter, multiply: multiply,
    held: held, valueMove: valueMove, power: powerOut, minus: minus, firstPower: firstPower, square: squareBoth,
    quadraticZero: quadraticZero, factorPairs: factorPairs, pair: tryPair, zero: zeroEach, solvedOr: solvedOr,
    quadraticFormula: quadraticFormula,
    available: available, play: play, solved: solved, finished: finished, insideMoves: insideMoves,
    tex: tex, plainTex: plainTex, bodyText: bodyText, cancelSteps: cancelSteps
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Engine;
  } else {
    root.AlgebraEngine = Engine;
  }
})(this);
