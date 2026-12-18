// Mob weapon damage page: loads data/mob-damage.json and draws the boost each hit shows, worked back from its damage,
// against the mob's level over the level on top of its hate list, on the formula's line for each count on the list, with a
// readout at any gap, a calculator and the tables. The hits all come from that one file.
(() => {
  const $ = id => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';

  // The boost, as measured: the agg/def bar's number (mob-bar.js), divided by 8, in whole percent.
  const PER_MEMBER = 20, PER_LEVEL = 3, MOST = 150, PER_PERCENT = 8, TOP = Math.floor(MOST / PER_PERCENT);
  const number = (gap, count) => Math.max(0, Math.min(MOST, PER_MEMBER * count + PER_LEVEL * gap));
  const rule = (gap, count) => Math.floor(number(gap, count) / PER_PERCENT);

  // The size of a hit from the file had the mob's boost been this many percent: the steps the page lists.
  const AR_CAP = 3950;
  function sizeAt(h, boost) {
    const ar = Math.min(Math.floor(h.skill * (100 + boost) / 100) + h.aao, AR_CAP, h.mbs ?? AR_CAP), mult = 1 + ar / 400;
    const low = Math.ceil(h.min * mult), high = Math.max(low, Math.ceil(h.max * mult) - Math.floor(h.ac / 10));
    let d = (h.hit === 'crit' ? high + Math.ceil(h.critBonus * mult) : low) + h.added;
    if (d > 13000) d = 11500 + Math.floor((d - 13000) / 4);
    else if (d > 10000) d = 10000 + Math.floor((d - 10000) / 2);
    return Math.floor(d * (100 - h.reflect) / 100);
  }
  // The boost a hit shows, worked back from its damage: the middle of those that come closest to it, to a twentieth of a
  // percent. Null where the hit can't tell one percent from the next: the AR is capped, or a percent is under 5 damage.
  function boostOf(h) {
    if (h.skill == null) return null;
    if (sizeAt(h, h.boost + 1) === sizeAt(h, h.boost - 1) || sizeAt(h, 10) - sizeAt(h, 0) < 50) return null;
    let best = Infinity, from = 0, to = 0;
    for (let i = -100; i <= 600; i++) {
      const off = Math.abs(sizeAt(h, i / 20) - h.seen);
      if (off < best) { best = off; from = i; }
      if (off === best) to = i;
    }
    return (from + to) / 40;
  }

  // One fixed color per count on the list (theory.css, --s-*, the hit chance chart's five); more than five draw in gray.
  const COLORS = { 1: 'cyan', 2: 'gold', 3: 'pink', 4: 'purple', 5: 'green' };
  const colorOf = n => (COLORS[n] ? `var(--s-${COLORS[n]})` : 'var(--muted)');
  const countName = n => (n === 1 ? '1 target on its hate list' : `${n} targets`);

  // The chart's span of the mob's level less the level on top, the agg/def bar page's.
  const LO = -30, HI = 50;
  const within = g => Math.max(LO, Math.min(HI, g));

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const nf = n => Math.round(n).toLocaleString('en');
  const signed = d => (d === 0 ? '0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`);
  const el = (name, attrs = {}, text) => {
    const node = document.createElementNS(SVG, name);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    if (text != null) node.textContent = text;
    return node;
  };
  const html = (name, cls, text) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const keyCell = (tag, color, text) => { const c = html(tag); const k = html('span', 'k'); k.style.setProperty('--c', color); c.append(k); if (text) c.append(text); return c; };

  let series = [], hits = [], geom = null;
  const state = { picked: new Set(), preview: null, hover: null };
  const isShown = s => state.picked.has(s.id) || s.id === state.preview || (!state.picked.size && !state.preview);

  fetch('data/mob-damage.json')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(() => {
      $('plot').textContent = location.protocol === 'file:'
        ? 'The hits could not be loaded: this page needs to be opened through a web server, not as a file.'
        : 'The hits could not be loaded.';
      $('plot').classList.add('caption');
    });

  function init(data) {
    // The chart's hits: those whose boost can be worked back, inside the chart's span, but for a fight's first hits, whose
    // boost isn't the formula's yet. One series per count among them, fewest first.
    hits = data.hits.map(h => ({ ...h, gap: h.mobLevel - h.onTop, shows: boostOf(h) }));
    const charted = hits.filter(h => h.shows != null && !h.early && h.gap >= LO && h.gap <= HI);
    series = [...new Set(charted.map(h => h.targets))].sort((a, b) => a - b).map(n => ({
      count: n, id: String(n), name: countName(n), color: colorOf(n),
      hits: charted.filter(h => h.targets === n),
    }));

    buildChips();
    buildCalculator();
    buildTables();
    $('counts').textContent = `${nf(charted.length)} of the ${nf(hits.length)} hits measured are on the chart; the rest are past its edges, capped, too small to be sure of their boost, or from a fight's first moments while the mob's agg/def is still settling.`;
    // The hits that check the formula: all but a fight's first, whose boost is the one the hit itself showed.
    const checks = hits.filter(h => !h.early), close = checks.filter(h => Math.abs(h.seen - h.formula) <= 2).length;
    const first = hits.length - checks.length;
    $('fit').textContent = first
      ? `There are ${nf(hits.length)} hits here. ${nf(first)} of them ${first === 1 ? 'is' : 'are'} from a fight's first moments, when the boost isn't the formula's yet, so ${first === 1 ? "it doesn't" : "they don't"} check it; the table of every hit marks ${first === 1 ? 'it' : 'them'} "early". Of the other ${nf(checks.length)}, ${nf(close)} are within 2 damage of the formula.`
      : `Of the ${nf(hits.length)} hits here, ${nf(close)} are within 2 damage of the formula.`;
    if (data.updated) {
      const d = data.updated;
      $('updated').textContent = `Updated ${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}.`;
    }
    const plot = $('plot');
    plot.setAttribute('aria-valuemin', LO); plot.setAttribute('aria-valuemax', HI);
    plot.onkeydown = onKey;
    plot.onblur = () => { if (getComputedStyle($('tip')).position !== 'static') { state.hover = null; showTip(); } };
    draw();
    showTip();
    new ResizeObserver(() => { draw(); showTip(); }).observe(plot);
  }

  // ---- Controls ----------------------------------------------------------------------------------------------------

  // The count buttons pick as the other pages' do: the first click leaves that count alone on the chart, each click
  // after adds one or takes one off, and taking the last off brings them all back; pointing at one previews it.
  function buildChips() {
    const box = $('chips');
    const mark = id => { for (const c of box.children) c.classList.toggle('previewing', id != null && c.dataset.id === id); };
    const preview = id => { if (state.preview !== id) { state.preview = id; mark(id); draw(); showTip(); } };
    let leaving = 0;
    const leave = id => { clearTimeout(leaving); leaving = setTimeout(() => { if (state.preview === id) preview(null); }, 150); };
    for (const s of series) {
      const b = html('button', 'chip');
      b.type = 'button';
      b.style.setProperty('--c', s.color);
      b.dataset.id = s.id;
      b.setAttribute('aria-pressed', 'false');
      b.append(html('span', 'key'), html('span', '', s.name));
      b.onclick = () => {
        state.picked.has(s.id) ? state.picked.delete(s.id) : state.picked.add(s.id);
        b.setAttribute('aria-pressed', String(state.picked.has(s.id)));
        box.classList.toggle('has-picks', state.picked.size > 0);
        state.preview = null; mark(null);
        draw(); showTip();
      };
      b.onpointerenter = e => { if (e.pointerType === 'mouse') { clearTimeout(leaving); preview(s.id); } };
      b.onpointerleave = () => { if (state.preview === s.id) leave(s.id); };
      b.onfocus = () => { if (b.matches(':focus-visible')) preview(s.id); };
      b.onblur = () => { if (state.preview === s.id && !b.matches(':hover')) preview(null); };
      box.append(b);
    }
  }

  // ---- The chart ---------------------------------------------------------------------------------------------------

  function draw() {
    const plot = $('plot');
    const W = Math.max(280, plot.clientWidth - 10), narrow = W < 560;
    const H = Math.round(Math.max(290, Math.min(470, W * 0.54)));
    const m = { t: 40, r: narrow ? 14 : 22, b: narrow ? 56 : 42, l: 46 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const vis = series.filter(isShown);
    const x = gap => m.l + (within(gap) - LO) / (HI - LO) * pw;
    const y = v => m.t + (TOP - v) / TOP * ph;
    geom = { W, H, m, pw, ph, x, y, narrow };

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': describe(vis) });
    const grid = el('g');
    for (let v = 0; v <= TOP; v += 3) {
      const yy = Math.round(y(v)) + 0.5;
      grid.append(el('line', { x1: m.l, x2: m.l + pw, y1: yy, y2: yy, class: v === 0 ? 'axisline' : 'gridline' }));
      grid.append(el('text', { x: m.l - 8, y: yy + 4, 'text-anchor': 'end', class: 'tick' }, `${v}%`));
    }
    for (let g = LO; g <= HI; g += pw >= 520 ? 10 : 20) {
      grid.append(el('line', { x1: x(g), x2: x(g), y1: m.t + ph, y2: m.t + ph + 5, class: 'axisline' }));
      grid.append(el('text', { x: x(g), y: m.t + ph + 19, 'text-anchor': g === LO ? 'start' : g === HI ? 'end' : 'middle', class: 'tick' }, signed(g)));
    }
    grid.append(el('text', { x: m.l - 38, y: 14, class: 'axis-title' }, "Boost to the mob's AR"));
    // The axis's name: one line where it fits, two on a narrow chart.
    const xName = ["How far the mob's level is above the level", 'of the target on top of its hate list'];
    if (narrow) xName.forEach((line, i) => grid.append(el('text', { x: m.l + pw, y: H - 19 + 14 * i, 'text-anchor': 'end', class: 'axis-title' }, line)));
    else grid.append(el('text', { x: m.l + pw, y: H - 5, 'text-anchor': 'end', class: 'axis-title' }, xName.join(' ')));
    svg.append(grid);

    for (const s of vis) {
      const g = el('g', { class: 'series', 'data-id': s.id, style: `--c:${s.color}` });
      // The formula gives whole percents at whole levels: a step up halfway to the first level with the next one.
      let d = `M${x(LO).toFixed(1)},${y(rule(LO, s.count)).toFixed(1)}`;
      for (let gap = LO + 1; gap <= HI; gap++)
        if (rule(gap, s.count) !== rule(gap - 1, s.count)) d += `H${x(gap - 0.5).toFixed(1)}V${y(rule(gap, s.count)).toFixed(1)}`;
      g.append(el('path', { d: `${d}H${x(HI).toFixed(1)}`, class: 'measured' }));
      for (const h of s.hits) g.append(el('circle', { cx: x(h.gap).toFixed(1), cy: y(h.shows).toFixed(1), r: narrow ? 3.8 : 5, class: narrow ? 'reading small' : 'reading' }));
      // The line's count, over where it reaches the top: past five on the list the colors are the same gray.
      const full = Math.ceil((TOP * PER_PERCENT - PER_MEMBER * s.count) / PER_LEVEL);
      if (full >= LO && full <= HI) g.append(el('text', { x: x(full), y: m.t - 9, 'text-anchor': 'middle', class: 'tick label' }, String(s.count)));
      svg.append(g);
    }
    svg.append(el('g', { id: 'hover' }));
    const area = el('rect', { x: m.l, y: m.t - 6, width: pw, height: ph + 12, class: 'hit' });
    svg.append(area);

    const previous = plot.querySelector('svg');
    previous ? previous.replaceWith(svg) : plot.prepend(svg);

    const gapAt = e => {
      const box = svg.getBoundingClientRect();
      return Math.round(within(LO + (e.clientX - box.left - m.l) / pw * (HI - LO)));
    };
    area.onpointermove = e => { state.hover = gapAt(e); showTip(); };
    area.onpointerdown = e => { state.hover = gapAt(e); showTip(); };
    area.onpointerleave = e => { if (e.pointerType === 'mouse') { state.hover = null; showTip(); } };
    drawHover();
  }

  const describe = vis => `The boost to the mob's AR against the mob's level less the level on top of its hate list, from ${signed(LO)} to ${signed(HI)}, for ${
    vis.map(s => s.name).join(', ')}. The table of every hit gives the hits.`;

  function drawHover() {
    const g = document.getElementById('hover');
    if (!g || !geom) return;
    g.replaceChildren();
    if (state.hover == null) return;
    const { x, y, m, ph } = geom, hx = Math.round(x(state.hover)) + 0.5;
    g.append(el('line', { x1: hx, x2: hx, y1: m.t, y2: m.t + ph, class: 'cross' }));
    for (const s of series) if (isShown(s)) g.append(el('circle', { cx: x(state.hover), cy: y(rule(state.hover, s.count)), r: 4.5, class: 'end', style: `--c:${s.color}` }));
  }

  // The readout at the gap under the pointer: the formula's boost for each count shown.
  function showTip() {
    const tip = $('tip'), plot = $('plot');
    drawHover();
    const docked = getComputedStyle(tip).position === 'static';
    const gap = state.hover;
    plot.setAttribute('aria-valuenow', gap ?? 0);
    if (gap == null) {
      plot.removeAttribute('aria-valuetext');
      tip.hidden = !docked;
      tip.replaceChildren(html('p', 'hint', "Touch or drag across the chart to read the boost at any gap between the mob's level and the level on top."));
      return;
    }
    const table = html('table'), spoken = [];
    for (const s of series) {
      if (!isShown(s)) continue;
      const v = rule(gap, s.count), tr = html('tr');
      tr.append(keyCell('td', s.color), html('td', 'v', `${v}%`), html('td', 'n', s.name));
      table.append(tr);
      spoken.push(`${s.name} ${v}%`);
    }
    const what = gap === 0 ? 'the same level as the one on top' : `${Math.abs(gap)} level${Math.abs(gap) === 1 ? '' : 's'} ${gap > 0 ? 'over' : 'under'} the one on top`;
    tip.replaceChildren(html('h3', '', `The boost, the mob ${what}`), table);
    tip.hidden = false;
    plot.setAttribute('aria-valuetext', `The mob ${what}: ${spoken.join('; ')}`);
    if (!docked && geom) {
      // Parked in the plot's bottom right corner, which the lines leave all but empty; while the crosshair is under it,
      // it moves to the top left.
      const { m, pw, ph } = geom, right = m.l + pw - tip.offsetWidth - 4, under = geom.x(gap) + 5 > right - 14;
      tip.style.transform = `translate(${Math.round(under ? m.l + 16 : right)}px, ${Math.round(under ? m.t + 8 : m.t + ph - tip.offsetHeight - 6)}px)`;
    } else tip.style.transform = '';
  }

  // Arrow keys read along the chart, as the pointer does, from the same level.
  function onKey(e) {
    const move = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key];
    if (move) state.hover = within((state.hover ?? 0) + move * (e.shiftKey ? 10 : 1));
    else if (e.key === 'Home') state.hover = LO;
    else if (e.key === 'End') state.hover = HI;
    else if (e.key === 'Escape') state.hover = null;
    else return;
    e.preventDefault();
    showTip();
  }

  // ---- Work out a boost --------------------------------------------------------------------------------------------

  function buildCalculator() {
    for (const id of ['calc-mob', 'calc-count', 'calc-top']) $(id).oninput = showCalculator;
    showCalculator();
  }

  function showCalculator() {
    const mob = +$('calc-mob').value, count = +$('calc-count').value, top = +$('calc-top').value;
    const out = $('calc-out');
    out.replaceChildren();
    const ok = id => { const f = $(id), v = +f.value; return f.value !== '' && Number.isInteger(v) && v >= +f.min && v <= +f.max; };
    if (!ok('calc-mob') || !ok('calc-count') || !ok('calc-top')) {
      out.textContent = `Enter whole numbers: the mob's level and the level of the target on top from ${$('calc-mob').min} to ${$('calc-mob').max}, and from ${$('calc-count').min} to ${$('calc-count').max} targets on its hate list.`;
      return;
    }
    const raw = PER_MEMBER * count + PER_LEVEL * (mob - top), v = number(mob - top, count);
    out.append(html('b', 'big', `${rule(mob - top, count)}%`), ' is the boost to its attack rating.');
    out.append(html('span', 'sub', `${PER_MEMBER} × ${count} target${count === 1 ? '' : 's'} on its hate list ${mob >= top ? '+' : '−'} ${PER_LEVEL} × ${Math.abs(mob - top)} level${Math.abs(mob - top) === 1 ? '' : 's'} = ${raw < 0 ? '−' + -raw : raw}${raw !== v ? `, held to ${v}` : ''}; ÷ ${PER_PERCENT}, rounded down.`));
  }

  // ---- Tables ------------------------------------------------------------------------------------------------------

  function buildTables() {
    // How the boost was worked out, the fight predicted beforehand: the Trash King's smallest hits on the level 151, one to
    // seven on his list, with no AAO debuff on him (those were a later test).
    for (const h of hits.filter(h => h.mob === 'Trash King' && h.hit === 'smallest' && h.onTop === 151 && !h.aao)) {
      const tr = html('tr');
      tr.append(html('th', '', String(h.targets)), html('td', '', `${h.boost}%`), html('td', '', nf(h.formula)), html('td', '', nf(h.seen)));
      $('boost-test').append(tr);
    }
    // Every hit, as the file has them; "–" for no AAO or damage buff, where how many were on the list isn't known, and
    // for the formula's damage on a fight's first hits, which it doesn't give.
    for (const h of hits) {
      const tr = html('tr');
      tr.append(html('th', 'words', h.mob));
      for (const v of [h.mobLevel, h.onTop, h.targets ?? '–', h.boost == null ? '–' : `${h.boost}%`, h.aao ? signed(h.aao) : '–', nf(h.ar), nf(h.ac), h.added ? signed(h.added) : '–', (h.hit === 'smallest' ? 'normal, min' : h.hit) + (h.early ? ', early' : ''), h.formula == null ? '–' : nf(h.formula), nf(h.seen)]) tr.append(html('td', '', String(v)));
      $('hits').append(tr);
    }
  }
})();
