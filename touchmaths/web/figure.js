/* touchmaths figures on the stage: a shape with labelled sides and angles.
   Role: present · Part of: touchmaths/figure
   Takes: a question with points, sides and (optionally) angles
   (touchmaths/perimeter.py and angles.py describe them; pythagoras.py
   adds right_angle; shapes.py adds outline, curves and dashed sides). Registers four step kinds with TouchStage (stage.js):

     figure   draws the shape: each side a line, each angle an arc; the
              given labels show (side labels outside their side, angle
              labels inside their corner)
     imply    {side, hold, caption}: a side worked out from others. The sides involved
              colour by role (parts teal and purple, the whole yellow), the
              source sides lift off as bars and slide straight onto the
              missing side's line, and the caption shows the working in the
              same colours. Sum: the parts fill the whole. Difference: the
              leftover is the missing side. The marks stay until the next tap
     name     {names: {side id: {name, tone}}, caption, ask (optional)}:
              each side gets its name (a, b, c) inside the shape beside it,
              in its tone, and the side colours to match; the names stay.
              ask [{side, prompt, sides, why: {side id: why}, reveal}]: the student
              taps those sides first, in turn (kit.ask on the lines)
     gather   {caption, items (optional: label ids, default every side)}:
              each item's mark lights up in turn and its label's pieces fly
              down into item + item + ... = total; the total flies down out
              of the question (the board step then makes the board)

   Side labels sit outside their side; when two overlap, the later one
   moves further out or along its side until it is clear. An angle label
   goes inside its corner only when its whole box fits inside the shape,
   clear of the other labels, close to the corner (ANGLE_FURTHEST);
   otherwise it sits outside, beyond the corner, with a leader line into
   the arc (lit with the arc). */
(function () {
  'use strict';

  // ---- Feel (editable) ------------------------------------------------------
  var LABEL_MS = 300;        // between given labels showing
  var IMPLY_MS = 1300;       // bars sliding onto an implied side
  var CAPTION_MS = 1000;     // the gather caption before the items move
  var SIDE_MS = 800;         // one item's pieces flying down to the line
  var SIDE_GAP_MS = 280;     // between items
  var PAD_X = 90;            // drawing units of room left and right of the shape, for labels
  var PAD_Y = 46;            // ...above and below
  var PAD_ANGLES = 70;       // ...on every side when the figure has angles (labels may sit outside)
  var LABEL_GAP = 8;         // drawing units between a side and its label
  var LABEL_TRIES = [0, 12, 26, 42];  // extra drawing units out to try when labels overlap
  var LABEL_SLIDE = 0.3;     // ...and how far along the side (share of its length) to try
  var ARC_RADIUS = 16;       // drawing units: the arc marking an angle
  var RIGHT_ANGLE = 13;      // drawing units: the side of the square marking a right angle
  var NAME_GAP = 16;         // drawing units inside a side for its name (a, b, c)
  var NAME_SLIDES = [0, 0.2, -0.2, 0.35, -0.35];   // shares of a side a name may slide along it
  var NAME_ASK_MS = 900;     // a side named by a tap, before the next ask
  var EXTEND = 74;           // drawing units a side carries on past its corner, for an exterior angle
  var EXTERIOR_ARC = 28;     // drawing units: the arc marking an exterior angle
  var EXTERIOR_LABEL = 50;   // drawing units from the corner to an exterior angle's label
  var SPLIT_MS = 450;        // between the diagonals splitting a polygon into triangles
  var RAY_ARC = 20;          // drawing units: the arc of an angle between crossing lines
  var RAY_LABEL = 24;        // drawing units out along the angle's middle to its label, to start with
  var LINE_SAMPLES = 60;     // points checked along each line when keeping a label off the lines
  var CHEVRON = 6;           // drawing units: half an arrow mark on a parallel line
  var CHEVRON_AT = 0.78;     // how far along a parallel line its arrow mark sits
  var TRACE_MS = 900;        // the F, Z or C drawing itself over the lines
  var TICK = 7;              // drawing units: half a tick mark on an equal side
  var COPY_MS = 900;         // a label copied onto an equal angle
  var CARRY_MS = 900;       // a board's answer flying onto its side of the figure
  var ANGLE_LABEL = 26;      // drawing units from the corner to an angle label inside, to start with
  var ANGLE_STEP = 6;        // ...moved further in by this until it fits inside the shape
  var ANGLE_FURTHEST = 46;   // ...but no further: past this a label reads as anyone's, so it goes outside
  var OUTSIDE_GAP = 16;      // drawing units beyond the corner for a label that does not fit inside
  var OUTSIDE_FURTHEST = 120; // ...moved further out until clear, but never further than this
  var FIT_TRIES = 4;         // redraws with more room when a label hangs off the figure
  var FIT_MARGIN = 12;       // drawing units of room beyond what a hanging label needs
  var REFIT_WAIT_MS = 200;   // after a resize, settle this long before checking the labels again

  var T = window.TouchStage;
  var kit = T.kit;

  function unit(dx, dy) {
    var size = Math.sqrt(dx * dx + dy * dy) || 1;
    return [dx / size, dy / size];
  }

  // ---- Drawing ------------------------------------------------------------------
  // Draw the figure; when a label hangs off the figure's box (and so off the
  // screen at a column's edge), draw it again with that much more room round
  // the shape, so every label and its leader line stay together on screen.
  function build(parts, q, before) {
    var extra = [0, 0];
    for (var attempt = 0; ; attempt++) {
      drawFigure(parts, q, extra, before);
      var over = overflow(parts);
      if ((!over[0] && !over[1]) || attempt >= FIT_TRIES) { break; }
      before = parts.figureEl.nextSibling;
      parts.figureEl.parentNode.removeChild(parts.figureEl);
      extra = [extra[0] + (over[0] ? over[0] + FIT_MARGIN : 0),
               extra[1] + (over[1] ? over[1] + FIT_MARGIN : 0)];
    }
    watchFit(parts, q);
  }

  // The fit above is measured once, as the question is built. Two things
  // can change the labels' size after that: KaTeX's fonts arriving (the
  // labels were measured in a stand-in font) and the window settling to
  // another width (labels keep their size while the figure shrinks). So
  // the fit is checked again when the fonts are ready, after a resize,
  // and just before the labels show (setup). Only while the question is
  // still on its figure: a redraw then loses nothing but shown labels,
  // which come back.
  function refit(parts, q) {
    if (!parts.figureEl || !parts.figureEl.parentNode) { return; }
    if (parts.figureStep !== undefined && parts.stepsSeen > parts.figureStep) { return; }   // moved on
    var over = overflow(parts);
    if (!over[0] && !over[1]) { return; }
    var shown = [];
    for (var id in parts.labels) {
      if (parts.labels.hasOwnProperty(id) && parts.labels[id].classList.contains('tm-shown')) { shown.push(id); }
    }
    var before = parts.figureEl.nextSibling;
    parts.figureEl.parentNode.removeChild(parts.figureEl);
    build(parts, q, before);
    shown.forEach(function (id) { if (parts.labels[id]) { kit.show(parts.labels[id]); } });
  }

  function watchFit(parts, q) {
    if (parts.fitWatched) { return; }
    parts.fitWatched = true;
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { refit(parts, q); });
    }
    var waiting = null;
    function resized() {
      if (!document.body.contains(parts.stage)) { window.removeEventListener('resize', resized); return; }
      clearTimeout(waiting);
      waiting = setTimeout(function () { refit(parts, q); }, REFIT_WAIT_MS);
    }
    window.addEventListener('resize', resized);
  }

  // How far (drawing units) the furthest label hangs off the figure's box,
  // across and down; 0 when every label is inside.
  function overflow(parts) {
    var box = parts.nameLayer.getBoundingClientRect();
    if (!box.width || !box.height) { return [0, 0]; }
    var x = 0, y = 0;
    for (var id in parts.labels) {
      if (!parts.labels.hasOwnProperty(id)) { continue; }
      var r = parts.labels[id].getBoundingClientRect();
      if (!r.width) { continue; }
      x = Math.max(x, box.left - r.left, r.right - box.right);
      y = Math.max(y, box.top - r.top, r.bottom - box.bottom);
    }
    return [x > 1 ? x * parts.frame.width / box.width : 0, y > 1 ? y * parts.frame.height / box.height : 0];
  }

  function drawFigure(parts, q, extra, before) {
    parts.labels = {};       // label id (side or angle) -> label element
    parts.marks = {};        // label id -> its svg mark (a side's line, an angle's arc)
    parts.markClass = {};    // label id -> the mark's resting class
    parts.leaders = {};      // angle id -> the leader line of a label placed outside
    parts.geometry = {};
    parts.bars = [];
    var figure = kit.make('div', 'tm-figure');
    (parts.left || parts.stage).insertBefore(figure, before || null);
    parts.figureEl = figure;
    var xs = [], ys = [];
    q.points.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); });
    // Room round the shape for labels: the question's own (pad: [x, y], for
    // short labels, so the shape fills more of the width), else by kind.
    var padX = (q.pad ? q.pad[0] : (q.angles ? PAD_ANGLES : PAD_X)) + extra[0];
    var padY = (q.pad ? q.pad[1] : (q.angles ? PAD_ANGLES : PAD_Y)) + extra[1];
    var frame = {minX: Math.min.apply(null, xs) - padX, minY: Math.min.apply(null, ys) - padY,
                 width: Math.max.apply(null, xs) - Math.min.apply(null, xs) + 2 * padX,
                 height: Math.max.apply(null, ys) - Math.min.apply(null, ys) + 2 * padY};
    var drawing = kit.svg('svg', {viewBox: [frame.minX, frame.minY, frame.width, frame.height].join(' ')}, figure);
    parts.drawing = drawing;
    // An open figure (part of a polygon: q.open) has its sides but no fill.
    // q.outline (point indexes) fills only those points, so a figure can
    // hold points off its edge: a circle's centre, a triangle's foot.
    if (!q.open) {
      var outline = q.outline ? q.outline.map(function (i) { return q.points[i]; }) : q.points;
      kit.svg('polygon', {'class': 'tm-shape',
                          points: outline.map(function (p) { return p.join(','); }).join(' ')}, drawing);
    }
    // Curves (a circle, an arc, a cylinder's ellipses): point indexes drawn
    // as one line, unlabelled; dashed ones are hidden edges.
    (q.curves || []).forEach(function (curve) {
      kit.svg('polyline', {'class': 'tm-side tm-curve' + (curve.dashed ? ' tm-dashed' : ''),
                           points: curve.points.map(function (i) { return q.points[i].join(','); }).join(' ')},
              drawing);
    });
    var labels = kit.make('div', 'tm-labels', figure);

    q.sides.forEach(function (side) {
      var a = q.points[side.a], b = q.points[side.b];
      var dx = b[0] - a[0], dy = b[1] - a[1], size = Math.sqrt(dx * dx + dy * dy) || 1;
      // Along the side, and its outward normal (a clockwise edge, y down: (dy, -dx)).
      parts.geometry[side.id] = {a: a, b: b, size: size, t: [dx / size, dy / size], n: [dy / size, -dx / size]};
      var sideClass = side.dashed ? 'tm-side tm-dashed' : 'tm-side';   // a height, a hidden edge
      parts.marks[side.id] = kit.svg('line', {'class': sideClass, x1: a[0], y1: a[1], x2: b[0], y2: b[1]}, drawing);
      parts.markClass[side.id] = sideClass;
      var label = kit.make('span', 'tm-label', labels);
      side.pieces.forEach(function (item) { kit.piece(item, label); });
      if (side.chip) { label.setAttribute('data-tm-chip', side.chip); }   // its chip flies from here
      parts.labels[side.id] = label;
    });
    if (q.right_angle !== undefined && q.right_angle !== null) { drawRightAngle(q, q.right_angle, drawing); }
    // Right angles inside the shape (a foot on a side): [corner, toward, toward].
    (q.right_marks || []).forEach(function (m) { drawRightAngle(q, m[0], drawing, m[1], m[2]); });
    parts.frame = frame;
    parts.nameLayer = labels;
    var placedAngles = [];
    (q.angles || []).forEach(function (angle) {
      drawAngle(parts, q, angle, drawing, labels, frame, figure, placedAngles);
    });
    (q.exterior || []).forEach(function (angle) { drawExterior(parts, q, angle, drawing, labels, frame); });
    if (q.parallel) { drawParallel(parts, q.parallel, drawing); }
    if (q.ticks) { drawTicks(parts, q.ticks, drawing); }
    parts.barLayer = kit.svg('g', {}, drawing);
    placeLabels(parts, q, frame);
  }

  // An angle between two rays from a point (lines crossing: angle.rays
  // [point, point]): its arc, and its label out along the middle of the
  // angle, further out until clear of the labels already placed.
  function drawRayAngle(parts, q, angle, drawing, labels, frame, placed) {
    var v = q.points[angle.at], a = q.points[angle.rays[0]], b = q.points[angle.rays[1]];
    var u1 = unit(a[0] - v[0], a[1] - v[1]), u2 = unit(b[0] - v[0], b[1] - v[1]);
    var p1 = [v[0] + u1[0] * RAY_ARC, v[1] + u1[1] * RAY_ARC];
    var p2 = [v[0] + u2[0] * RAY_ARC, v[1] + u2[1] * RAY_ARC];
    var sweep = u1[0] * u2[1] - u1[1] * u2[0] > 0 ? 1 : 0;
    parts.marks[angle.id] = kit.svg('path', {'class': 'tm-arc', d: 'M' + p1.join(',') + ' A' + RAY_ARC + ',' +
                                    RAY_ARC + ' 0 0,' + sweep + ' ' + p2.join(',')}, drawing);
    parts.markClass[angle.id] = 'tm-arc';
    var label = kit.make('span', 'tm-label tm-angle-label', labels);
    angle.pieces.forEach(function (item) { kit.piece(item, label); });
    label.style.transform = 'translate(-50%,-50%)';
    label.style.webkitTransform = label.style.transform;
    parts.labels[angle.id] = label;
    // Out along the middle of the angle, the label's near edge toward the
    // corner, further out until it crosses no line and no other label.
    var middle = unit(u1[0] + u2[0], u1[1] + u2[1]);
    var layer = labels.getBoundingClientRect();
    function onPage(p) {
      return [layer.left + (p[0] - frame.minX) / frame.width * layer.width,
              layer.top + (p[1] - frame.minY) / frame.height * layer.height];
    }
    var lines = q.sides.map(function (side) { return [onPage(q.points[side.a]), onPage(q.points[side.b])]; });
    function crosses(box) {
      return lines.some(function (line) {
        for (var k = 0; k <= LINE_SAMPLES; k++) {
          var x = line[0][0] + (line[1][0] - line[0][0]) * k / LINE_SAMPLES;
          var y = line[0][1] + (line[1][1] - line[0][1]) * k / LINE_SAMPLES;
          if (x > box.left - 3 && x < box.right + 3 && y > box.top - 3 && y < box.bottom + 3) { return true; }
        }
        return false;
      });
    }
    var away = 'translate(' + (middle[0] > 0.3 ? '0' : middle[0] < -0.3 ? '-100%' : '-50%') + ',' +
               (middle[1] > 0.3 ? '0' : middle[1] < -0.3 ? '-100%' : '-50%') + ')';
    var found = false;
    for (var reach = RAY_LABEL; reach <= RAY_LABEL * 4 && !found; reach += ANGLE_STEP) {
      [away, 'translate(-50%,-50%)'].forEach(function (anchor) {
        if (found) { return; }
        label.style.transform = anchor;
        label.style.webkitTransform = anchor;
        putLabel(label, v[0] + middle[0] * reach, v[1] + middle[1] * reach, frame);
        var box = label.getBoundingClientRect();
        found = !crosses(box) && !placed.some(function (other) { return kit.overlaps(other, box); });
      });
    }
    if (!found) {
      label.style.transform = away;
      label.style.webkitTransform = away;
      putLabel(label, v[0] + middle[0] * RAY_LABEL, v[1] + middle[1] * RAY_LABEL, frame);
    }
    placed.push(label.getBoundingClientRect());
  }

  // Arrow marks on parallel lines: one chevron along each, the same way.
  function drawParallel(parts, ids, drawing) {
    ids.forEach(function (id) {
      var g = parts.geometry[id];
      var m = [g.a[0] + g.t[0] * g.size * CHEVRON_AT, g.a[1] + g.t[1] * g.size * CHEVRON_AT];
      var tip = [m[0] + g.t[0] * CHEVRON, m[1] + g.t[1] * CHEVRON];
      var back1 = [m[0] - g.t[0] * CHEVRON + g.n[0] * CHEVRON, m[1] - g.t[1] * CHEVRON + g.n[1] * CHEVRON];
      var back2 = [m[0] - g.t[0] * CHEVRON - g.n[0] * CHEVRON, m[1] - g.t[1] * CHEVRON - g.n[1] * CHEVRON];
      kit.svg('path', {'class': 'tm-chevron', d: 'M' + back1.join(',') + ' L' + tip.join(',') + ' L' + back2.join(',')},
              drawing);
    });
  }

  // Equal sides: a short tick across the middle of each.
  function drawTicks(parts, ids, drawing) {
    ids.forEach(function (id) {
      var g = parts.geometry[id];
      var m = [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
      kit.svg('line', {'class': 'tm-chevron', x1: m[0] - g.n[0] * TICK, y1: m[1] - g.n[1] * TICK,
                       x2: m[0] + g.n[0] * TICK, y2: m[1] + g.n[1] * TICK}, drawing);
    });
  }

  // An exterior angle: the side into the corner carried on past it
  // (dashed), and the arc from there round to the next side, its label
  // outside. angle: {id, at, before, after, pieces, given}.
  function drawExterior(parts, q, angle, drawing, labels, frame) {
    var v = q.points[angle.at], before = q.points[angle.before], after = q.points[angle.after];
    var on = unit(v[0] - before[0], v[1] - before[1]), next = unit(after[0] - v[0], after[1] - v[1]);
    var reach = [v[0] + on[0] * EXTEND, v[1] + on[1] * EXTEND];
    kit.svg('line', {'class': 'tm-extend', x1: v[0], y1: v[1], x2: reach[0], y2: reach[1]}, drawing);
    var p1 = [v[0] + on[0] * EXTERIOR_ARC, v[1] + on[1] * EXTERIOR_ARC];
    var p2 = [v[0] + next[0] * EXTERIOR_ARC, v[1] + next[1] * EXTERIOR_ARC];
    var sweep = on[0] * next[1] - on[1] * next[0] > 0 ? 1 : 0;
    parts.marks[angle.id] = kit.svg('path', {'class': 'tm-arc', d: 'M' + p1.join(',') + ' A' + EXTERIOR_ARC + ',' +
                                    EXTERIOR_ARC + ' 0 0,' + sweep + ' ' + p2.join(',')}, drawing);
    parts.markClass[angle.id] = 'tm-arc';
    var label = kit.make('span', 'tm-label tm-angle-label', labels);
    angle.pieces.forEach(function (item) { kit.piece(item, label); });
    label.style.transform = 'translate(-50%,-50%)';
    label.style.webkitTransform = label.style.transform;
    var middle = unit(on[0] + next[0], on[1] + next[1]);
    putLabel(label, v[0] + middle[0] * EXTERIOR_LABEL, v[1] + middle[1] * EXTERIOR_LABEL, frame);
    parts.labels[angle.id] = label;
  }

  // A small square in a corner: the right angle.
  function drawRightAngle(q, at, drawing, toward, toward2) {
    var count = q.points.length, v = q.points[at];
    var before = q.points[toward !== undefined ? toward : (at + count - 1) % count];
    var after = q.points[toward2 !== undefined ? toward2 : (at + 1) % count];
    var u1 = unit(before[0] - v[0], before[1] - v[1]), u2 = unit(after[0] - v[0], after[1] - v[1]);
    var p1 = [v[0] + u1[0] * RIGHT_ANGLE, v[1] + u1[1] * RIGHT_ANGLE];
    var p2 = [p1[0] + u2[0] * RIGHT_ANGLE, p1[1] + u2[1] * RIGHT_ANGLE];
    var p3 = [v[0] + u2[0] * RIGHT_ANGLE, v[1] + u2[1] * RIGHT_ANGLE];
    kit.svg('path', {'class': 'tm-right', d: 'M' + p1.join(',') + ' L' + p2.join(',') + ' L' + p3.join(',')}, drawing);
  }

  // Is point p (drawing units) inside the polygon? (ray casting)
  function inside(points, p) {
    var hit = false;
    for (var i = 0, j = points.length - 1; i < points.length; j = i++) {
      var a = points[i], b = points[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) &&
          p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) { hit = !hit; }
    }
    return hit;
  }

  // How many corners of a label's box sit inside the shape (0 to 4),
  // the box read from the page and turned into drawing units.
  function cornersInside(label, figure, frame, points) {
    var f = figure.getBoundingClientRect(), r = label.getBoundingClientRect();
    if (!f.width || !f.height) { return 4; }
    function toDrawing(x, y) {
      return [frame.minX + (x - f.left) / f.width * frame.width, frame.minY + (y - f.top) / f.height * frame.height];
    }
    return [toDrawing(r.left, r.top), toDrawing(r.right, r.top), toDrawing(r.right, r.bottom),
            toDrawing(r.left, r.bottom)].filter(function (p) { return inside(points, p); }).length;
  }

  // An angle: an arc in its corner and its label. Inside first, along the
  // line that halves the corner, moving further in until the whole box is
  // inside the shape and clear of the other labels. When no place inside
  // fits, outside: beyond the corner on the same line, moving out until
  // clear, with a leader line from the label into the arc.
  function drawAngle(parts, q, angle, drawing, labels, frame, figure, placed) {
    if (angle.rays) { drawRayAngle(parts, q, angle, drawing, labels, frame, placed); return; }
    var count = q.points.length, v = q.points[angle.at];
    var before = q.points[(angle.at + count - 1) % count], after = q.points[(angle.at + 1) % count];
    var u1 = unit(before[0] - v[0], before[1] - v[1]), u2 = unit(after[0] - v[0], after[1] - v[1]);
    var p1 = [v[0] + u1[0] * ARC_RADIUS, v[1] + u1[1] * ARC_RADIUS];
    var p2 = [v[0] + u2[0] * ARC_RADIUS, v[1] + u2[1] * ARC_RADIUS];
    var sweep = u1[0] * u2[1] - u1[1] * u2[0] > 0 ? 1 : 0;
    parts.marks[angle.id] = kit.svg('path', {'class': 'tm-arc', d: 'M' + p1.join(',') + ' A' + ARC_RADIUS + ',' +
                                    ARC_RADIUS + ' 0 0,' + sweep + ' ' + p2.join(',')}, drawing);
    parts.markClass[angle.id] = 'tm-arc';
    var into = unit(u1[0] + u2[0], u1[1] + u2[1]);
    var label = kit.make('span', 'tm-label tm-angle-label', labels);
    angle.pieces.forEach(function (item) { kit.piece(item, label); });
    if (angle.chip) { label.setAttribute('data-tm-chip', angle.chip); }   // its chip (θ = 30°) flies from here
    label.style.transform = 'translate(-50%,-50%)';
    label.style.webkitTransform = label.style.transform;
    parts.labels[angle.id] = label;
    function clearOfOthers() {
      var box = label.getBoundingClientRect();
      return !placed.some(function (other) { return kit.overlaps(other, box); });
    }
    for (var reach = ANGLE_LABEL; reach <= ANGLE_FURTHEST; reach += ANGLE_STEP) {
      putLabel(label, v[0] + into[0] * reach, v[1] + into[1] * reach, frame);
      if (cornersInside(label, figure, frame, q.points) === 4 && clearOfOthers()) {
        placed.push(label.getBoundingClientRect());
        return;
      }
    }
    // Outside: the near edge of the label on the line beyond the corner.
    var out = [-into[0], -into[1]];
    var tx = out[0] > 0.5 ? '0' : (out[0] < -0.5 ? '-100%' : '-50%');
    var ty = out[1] > 0.5 ? '0' : (out[1] < -0.5 ? '-100%' : '-50%');
    label.style.transform = 'translate(' + tx + ',' + ty + ')';
    label.style.webkitTransform = label.style.transform;
    var away = OUTSIDE_GAP;
    for (; away <= OUTSIDE_FURTHEST; away += ANGLE_STEP) {
      putLabel(label, v[0] + out[0] * away, v[1] + out[1] * away, frame);
      if (clearOfOthers()) { break; }
    }
    away = Math.min(away, OUTSIDE_FURTHEST);
    putLabel(label, v[0] + out[0] * away, v[1] + out[1] * away, frame);
    placed.push(label.getBoundingClientRect());
    var tip = [v[0] + into[0] * ARC_RADIUS * 0.6, v[1] + into[1] * ARC_RADIUS * 0.6];
    var end = [v[0] + out[0] * (away - 3), v[1] + out[1] * (away - 3)];
    var leader = kit.svg('g', {'class': 'tm-leader'}, drawing);
    kit.svg('line', {x1: end[0], y1: end[1], x2: tip[0], y2: tip[1]}, leader);
    kit.svg('circle', {cx: tip[0], cy: tip[1], r: 2.6}, leader);
    parts.leaders[angle.id] = leader;
  }

  function putLabel(label, x, y, frame) {
    label.style.left = ((x - frame.minX) / frame.width * 100) + '%';
    label.style.top = ((y - frame.minY) / frame.height * 100) + '%';
  }

  // Each side label outside its side, its near edge on the side; when it
  // would cover a label already placed, try further out and along the side.
  function placeLabels(parts, q, frame) {
    var placed = [];
    (q.angles || []).forEach(function (angle) { placed.push(parts.labels[angle.id].getBoundingClientRect()); });
    q.sides.forEach(function (side) {
      if (!side.pieces.length) { return; }
      var g = parts.geometry[side.id], label = parts.labels[side.id];
      var tx = g.n[0] > 0.5 ? '0' : (g.n[0] < -0.5 ? '-100%' : '-50%');
      var ty = g.n[1] > 0.5 ? '0' : (g.n[1] < -0.5 ? '-100%' : '-50%');
      label.style.transform = 'translate(' + tx + ',' + ty + ')';
      label.style.webkitTransform = label.style.transform;
      var mid = [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
      var slides = [0, LABEL_SLIDE * g.size, -LABEL_SLIDE * g.size];
      var clear = false;
      for (var i = 0; i < LABEL_TRIES.length && !clear; i++) {
        for (var j = 0; j < slides.length && !clear; j++) {
          var out = LABEL_GAP + LABEL_TRIES[i];
          putLabel(label, mid[0] + g.n[0] * out + g.t[0] * slides[j],
                   mid[1] + g.n[1] * out + g.t[1] * slides[j], frame);
          var box = label.getBoundingClientRect();
          clear = !placed.some(function (other) { return kit.overlaps(other, box); });
        }
      }
      if (!clear) { putLabel(label, mid[0] + g.n[0] * LABEL_GAP, mid[1] + g.n[1] * LABEL_GAP, frame); }
      placed.push(label.getBoundingClientRect());
    });
  }

  function mark(parts, id, extra) {
    parts.marks[id].setAttribute('class', parts.markClass[id] + (extra ? ' ' + extra : ''));
    if (parts.leaders[id]) { parts.leaders[id].setAttribute('class', 'tm-leader' + (extra ? ' ' + extra : '')); }
  }

  function light(parts, ids, on) {
    ids.forEach(function (id) { mark(parts, id, on ? 'tm-lit' : ''); });
  }

  // Colour the marks in a step by role; their labels get a matching underline.
  function tone(parts, tones) {
    for (var id in tones) {
      if (!tones.hasOwnProperty(id)) { continue; }
      mark(parts, id, 'tm-tone-' + tones[id]);
      parts.labels[id].classList.add('tm-tone-' + tones[id]);
    }
  }

  // Clear the last step's colours and bars (the start of every step). It
  // also counts the steps begun, so refit knows when the figure has moved on.
  function clear(parts) {
    parts.stepsSeen = (parts.stepsSeen || 0) + 1;
    for (var id in parts.marks) {
      if (!parts.marks.hasOwnProperty(id)) { continue; }
      mark(parts, id, '');
      parts.labels[id].className = parts.labels[id].className.replace(/\s*tm-tone-\d/g, '');
    }
    parts.bars.forEach(function (bar) { if (bar.parentNode) { bar.parentNode.removeChild(bar); } });
    parts.bars = [];
  }

  // ---- The steps --------------------------------------------------------------------
  function setup(parts, q, quick, done) {
    parts.figureStep = parts.stepsSeen;
    refit(parts, q);   // the page has settled since the build: labels still on screen?
    var given = q.sides.filter(function (side) { return side.given && side.pieces.length; })
      .concat((q.angles || []).filter(function (angle) { return angle.given; }))
      .concat((q.exterior || []).filter(function (angle) { return angle.given; }));
    var index = 0;
    (function one() {
      if (index >= given.length) { done(); return; }
      kit.show(parts.labels[given[index++].id]);
      kit.later(LABEL_MS, one, quick);
    })();
  }

  // The source sides become bars and slide straight onto the line the
  // missing side lies on: for parallel sides that lines them up exactly,
  // so the parts fill the whole (sum) or leave the missing part (difference).
  function imply(parts, side, quick, done, step) {
    var target = parts.labels[side.id];
    // hold: the side is worked out on a board next (perimeter.py working),
    // so its label waits for the carry, and the caption says what to work out.
    var hold = !!(step && step.hold);
    kit.caption(parts, (step && step.caption) || side.from.note);
    if (quick) { if (!hold) { kit.show(target); } done(); return; }
    var tones = side.from.tones || {};
    tone(parts, tones);
    var line = parts.geometry[side.id];
    var bars = side.from.sides.map(function (id) {
      var source = parts.geometry[id];
      var el = kit.svg('line', {'class': 'tm-bar tm-tone-' + (tones[id] || 1),
                                x1: source.a[0], y1: source.a[1], x2: source.b[0], y2: source.b[1]}, parts.barLayer);
      parts.bars.push(el);
      var away = (source.a[0] - line.a[0]) * line.n[0] + (source.a[1] - line.a[1]) * line.n[1];
      return {el: el, source: source, dx: -away * line.n[0], dy: -away * line.n[1]};
    });
    kit.tween(IMPLY_MS, function (t) {
      bars.forEach(function (bar) {
        bar.el.setAttribute('x1', bar.source.a[0] + bar.dx * t);
        bar.el.setAttribute('y1', bar.source.a[1] + bar.dy * t);
        bar.el.setAttribute('x2', bar.source.b[0] + bar.dx * t);
        bar.el.setAttribute('y2', bar.source.b[1] + bar.dy * t);
      });
    }, function () { if (!hold) { kit.show(target); } done(); }, false);
  }

  function itemsOf(q, ids) {
    var all = q.sides.concat(q.angles || []);
    if (!ids) { return q.sides; }
    return ids.map(function (id) { return all.filter(function (item) { return item.id === id; })[0]; });
  }

  function gather(parts, q, step, quick, done) {
    kit.caption(parts, step.caption);
    var line = kit.make('div', 'tm-line', parts.tray);
    var plan = itemsOf(q, step.items).map(function (item, index) {
      return {item: item,
              joiner: index ? kit.piece({tex: '+', family: 'op'}, line) : null,
              landing: item.pieces.map(function (piece) { return kit.piece(piece, line); })};
    });
    var equals = kit.piece({tex: '=', family: 'op'}, line);
    var total = kit.piece({tex: String(q.total), family: q.total_family}, line);
    var index = 0;

    function oneItem() {
      if (index >= plan.length) { theTotal(); return; }
      var entry = plan[index++];
      if (entry.joiner) { kit.land(entry.joiner); }
      if (!quick) {
        light(parts, [entry.item.id], true);
        var from = parts.labels[entry.item.id].children;
        entry.landing.forEach(function (slot, i) { kit.fly(parts.stage, from[i], slot, SIDE_MS); });
      }
      kit.later(SIDE_MS, function () {
        entry.landing.forEach(kit.land);
        light(parts, [entry.item.id], false);
        kit.later(SIDE_GAP_MS, oneItem, quick);
      }, quick);
    }

    function theTotal() {
      kit.land(equals);
      var source = parts.statement.querySelector('[data-tm-total]');
      if (source && !quick) { kit.fly(parts.stage, source, total, SIDE_MS); }
      kit.later(SIDE_MS, function () { kit.land(total); done(); }, quick || !source);
    }

    kit.later(CAPTION_MS, oneItem, quick);
  }

  // Name sides in their tones (the hypotenuse c, the others a and b): a
  // name sits beside the middle of its side, toward the middle of the
  // triangle the named sides make (so a side shared by two triangles is
  // named on the side of the one in play). Clear of the labels showing and
  // the other names: slid along the side, then further in, when it would
  // sit on one.
  function name(parts, q, step, quick, done) {
    // A second naming (the next triangle) replaces the first.
    (parts.nameTags || []).forEach(function (old) { if (old.parentNode) { old.parentNode.removeChild(old); } });
    parts.nameTags = [];
    var centre = namedCentre(q, step.names);
    var tones = {}, placed = [], tagged = {};
    for (var lid in parts.labels) {
      if (parts.labels.hasOwnProperty(lid) && parts.labels[lid].classList.contains('tm-shown')) {
        placed.push(parts.labels[lid].getBoundingClientRect());
      }
    }
    function putTag(id) {
      if (tagged[id] || !step.names.hasOwnProperty(id)) { return; }
      tagged[id] = true;
      var entry = step.names[id], g = parts.geometry[id];
      tones[id] = entry.tone;
      var tag = kit.make('span', 'tm-name tm-tone-' + entry.tone, parts.nameLayer);
      parts.nameTags.push(tag);
      kit.tex(tag, entry.name);
      var mid = [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
      var inward = unit(centre[0] - mid[0], centre[1] - mid[1]);
      if (!inward[0] && !inward[1]) { inward = [-g.n[0], -g.n[1]]; }
      var spot = null;
      for (var depth = 1; depth <= 2 && !spot; depth++) {
        for (var k = 0; k < NAME_SLIDES.length; k++) {
          var along = NAME_SLIDES[k] * g.size, away = NAME_GAP * depth;
          var x = mid[0] + inward[0] * away + g.t[0] * along, y = mid[1] + inward[1] * away + g.t[1] * along;
          putLabel(tag, x, y, parts.frame);
          var box = tag.getBoundingClientRect();
          if (!placed.some(function (other) { return kit.overlaps(other, box); })) { spot = [x, y]; break; }
        }
      }
      if (!spot) { putLabel(tag, mid[0] + inward[0] * NAME_GAP, mid[1] + inward[1] * NAME_GAP, parts.frame); }
      placed.push(tag.getBoundingClientRect());
      kit.show(tag);
      if (!quick) { mark(parts, id, 'tm-tone-' + entry.tone); }
    }
    // Asked first (2026-12-04: naming sides is the student's step):
    // step.ask [{side, prompt, why: {side id: why}}], in turn. Every side of
    // the triangle takes a tap (a wide, unseen line over it); the right one
    // gets its name, a wrong one says what it is.
    var asked = step.ask || [];
    function next(index) {
      if (index >= asked.length) { finish(); return; }
      var entry = asked[index];
      kit.caption(parts, entry.prompt);
      var drawing = parts.marks[entry.side].parentNode;
      var options = (entry.sides || Object.keys(step.names)).map(function (id) {
        var g = parts.geometry[id];
        var hit = kit.svg('line', {'class': 'tm-side-hit', x1: g.a[0], y1: g.a[1], x2: g.b[0], y2: g.b[1]}, drawing);
        return {el: hit, id: id, why: (entry.why || {})[id] || null};
      });
      kit.ask(parts, options, entry.side, function () {
        options.forEach(function (option) { if (option.el.parentNode) { option.el.parentNode.removeChild(option.el); } });
        putTag(entry.side);
        if (entry.reveal) { kit.caption(parts, entry.reveal); }
        kit.later(NAME_ASK_MS, function () { next(index + 1); }, quick);
      }, quick);
    }
    function finish() {
      kit.caption(parts, step.caption);
      Object.keys(step.names).forEach(putTag);
      if (!quick) { tone(parts, tones); }
      kit.later(LABEL_MS * 2, done, quick);
    }
    next(0);
  }

  // Side hits are removed when the step goes (a tap may not have come).
  function clearName(parts) {
    var hits = parts.stage.querySelectorAll('.tm-side-hit');
    for (var i = 0; i < hits.length; i++) { hits[i].parentNode.removeChild(hits[i]); }
  }

  // An answer carried from the board onto the figure: the solved line
  // flies to the side's label, which then shows the length and becomes the
  // chip for the next board (data-tm-chip = step.key).
  function carry(parts, q, step, quick, done) {
    kit.caption(parts, step.caption);
    var label = parts.labels[step.side];
    var from = parts.tray.querySelector('.ak-note') || parts.tray.querySelector('.ak-live');
    if (from && label && !quick) { kit.fly(parts.stage, from, label, CARRY_MS); }
    kit.later(CARRY_MS, function () {
      if (label) {
        label.innerHTML = '';
        // Its pieces when it has them (a side the gather flies piece by piece).
        (step.pieces || [{tex: step.tex, family: ''}]).forEach(function (piece) { kit.piece(piece, label); });
        label.setAttribute('data-tm-chip', step.key);
        kit.show(label);
        if (!quick) { light(parts, [step.side], true); }
      }
      done();
    }, quick || !from);
  }

  // The middle of the triangle (or shape) the named sides make: the mean
  // of their corners.
  function namedCentre(q, names) {
    var corners = {}, sum = [0, 0], count = 0;
    q.sides.forEach(function (side) {
      if (names.hasOwnProperty(side.id)) { corners[side.a] = true; corners[side.b] = true; }
    });
    for (var at in corners) {
      if (corners.hasOwnProperty(at)) { sum[0] += q.points[at][0]; sum[1] += q.points[at][1]; count += 1; }
    }
    return count ? [sum[0] / count, sum[1] / count] : [0, 0];
  }

  // A polygon split into triangles from one corner: the diagonals drawn
  // one by one. step: {from: corner, caption}.
  function split(parts, q, step, quick, done) {
    kit.caption(parts, step.caption);
    var count = q.points.length, from = q.points[step.from], to = [];
    for (var k = 2; k < count - 1; k++) { to.push(q.points[(step.from + k) % count]); }
    var index = 0;
    (function one() {
      if (index >= to.length) { kit.later(SPLIT_MS, done, quick); return; }
      var end = to[index++];
      var line = kit.svg('line', {'class': 'tm-diagonal', x1: from[0], y1: from[1], x2: end[0], y2: end[1]},
                         parts.drawing);
      kit.later(30, function () { kit.show(line); }, quick);
      kit.later(SPLIT_MS, one, quick);
    })();
  }

  // A shape drawn over the figure (the F, Z or C of parallel lines): each
  // line a polyline through points, drawn along its length; the items'
  // marks lit; the rule as the caption. step: {lines, items, caption}.
  function trace(parts, q, step, quick, done) {
    kit.caption(parts, step.caption);
    (parts.traces || []).forEach(function (old) { if (old.parentNode) { old.parentNode.removeChild(old); } });
    parts.traces = [];
    step.lines.forEach(function (line) {
      var path = kit.svg('polyline', {'class': 'tm-trace',
                                      points: line.map(function (at) { return q.points[at].join(','); }).join(' ')},
                         parts.drawing);
      parts.traces.push(path);
      var length = path.getTotalLength ? path.getTotalLength() : 0;
      if (quick || !length) { return; }
      path.style.strokeDasharray = length;
      path.style.strokeDashoffset = length;
      kit.later(30, function () {
        path.style.transition = 'stroke-dashoffset ' + TRACE_MS + 'ms ease-in-out';
        path.style.strokeDashoffset = '0';
      }, quick);
    });
    light(parts, step.items || [], true);
    kit.later(TRACE_MS + 200, done, quick);
  }

  // A label copied to an equal angle (isosceles base angles): it flies
  // from one to the other, both arcs lit, and the copy shows.
  function copy(parts, q, step, quick, done) {
    kit.caption(parts, step.caption);
    var from = parts.labels[step.from], to = parts.labels[step.to];
    if (!quick) {
      light(parts, [step.from, step.to], true);
      kit.fly(parts.stage, from, to, COPY_MS);
    }
    kit.later(COPY_MS, function () { kit.show(to); done(); }, quick);
  }

  function sideById(q, id) {
    return q.sides.filter(function (side) { return side.id === id; })[0];
  }

  T.step('figure', {build: build, clear: clear,
                    play: function (parts, q, step, quick, done) { setup(parts, q, quick, done); }});
  T.step('imply', {play: function (parts, q, step, quick, done) { imply(parts, sideById(q, step.side), quick, done, step); }});
  T.step('gather', {play: function (parts, q, step, quick, done) { gather(parts, q, step, quick, done); }});
  T.step('name', {play: name, clear: clearName});
  T.step('carry', {play: carry});
  T.step('split', {play: split});
  T.step('trace', {play: trace});
  T.step('copy', {play: copy});
})();
