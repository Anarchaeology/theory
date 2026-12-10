// A mob's agg/def bar page: loads data/mob-bar.json and draws every bar the mobs sent against the mob's level over the
// level on top of its hate list, on the rule's line for each count on the list, a readout at any gap, a calculator and
// the tables. The bars all come from that one file.
(() => {
  const $ = id => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';

  // The rule, as measured: 20 for each on the list, 3 for each level over whoever is on top (a level of null: nobody
  // clearly on top, the 20s alone), held to 0..150. The page states its numbers from here.
  const PER_MEMBER = 20, PER_LEVEL = 3, MOST = 150;
  const rule = (gap, count) => Math.max(0, Math.min(MOST, PER_MEMBER * count + (gap == null ? 0 : PER_LEVEL * gap)));

  // One fixed color per count on the list (theory.css, --s-*, the hit chance chart's five); more than five draw in gray.
  const COLORS = { 1: 'cyan', 2: 'gold', 3: 'pink', 4: 'purple', 5: 'green' };
  const colorOf = n => (COLORS[n] ? `var(--s-${COLORS[n]})` : 'var(--muted)');
  const countName = n => (n === 1 ? '1 target on its hate list' : `${n} targets`);

  // The chart's span of the mob's level less the level on top: wide enough for every line's slope from 0 to 150, for
  // one to four on the list (the counts with bars inside the bounds). Past it the rule is at 0 or at 150.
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

  let series = [], readings = [], tests = [], geom = null;
  const state = { picked: new Set(), preview: null, hover: null };
  const isShown = s => state.picked.has(s.id) || s.id === state.preview || (!state.picked.size && !state.preview);

  fetch('data/mob-bar.json')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(() => {
      $('plot').textContent = location.protocol === 'file:'
        ? 'The bars could not be loaded: this page needs to be opened through a web server, not as a file.'
        : 'The bars could not be loaded.';
      $('plot').classList.add('caption');
    });

  function init(data) {
    tests = data.tests;
    readings = data.readings.map(r => {
      const gap = r.onTop == null ? null : r.mobLevel - r.onTop, bound = r.bar <= 0 || r.bar >= MOST;
      // How many counted and who was on top can be told unless the bar is at a bound with more than one on the list:
      // there it fits nearly any count and any level on top. With nobody on top there's no gap to chart.
      const told = !(bound && gap != null && r.members.length > 1);
      return { ...r, gap, bound, told, charted: told && gap != null && gap >= LO && gap <= HI };
    });
    // The chart's bars: those told, with someone on top, inside the chart's span (further out the rule is flat, and a
    // dot at the edge would sit at a gap it wasn't measured at). One series per count among them, fewest first.
    const charted = readings.filter(r => r.charted);
    series = [...new Set(charted.map(r => r.counted))].sort((a, b) => a - b).map(n => ({
      count: n, id: String(n), name: countName(n), color: colorOf(n),
      readings: charted.filter(r => r.counted === n),
    }));

    buildChips();
    buildCalculator();
    buildTables();
    const nobody = readings.filter(r => r.gap == null), onChart = series.reduce((a, s) => a + s.readings.length, 0);
    $('counts').textContent = `${nf(readings.length)} values from ${nf(tests.length)} tests, ${nf(onChart)} of them on the chart; the table below lists every one.`;
    // The bars just inside the bounds, within ten of either, as the data has them; no sentence when there are none.
    const edge = [...new Set(readings.filter(r => r.told && r.bar > 0 && r.bar < MOST && (r.bar <= 10 || r.bar >= MOST - 10)).map(r => r.bar))]
      .sort((a, b) => a - b);
    $('edge').textContent = edge.length ? `Bars just inside them read as the rule says: ${edge.join(', ')}.` : '';
    $('nobody').textContent = nobody.length
      ? `Of the bars here, ${nf(nobody.length)} were sent so: ${[...new Set(nobody.map(r => r.bar))].sort((a, b) => a - b).join(', ')}.`
      : '';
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
    const m = { t: 24, r: narrow ? 14 : 22, b: narrow ? 56 : 42, l: 46 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const vis = series.filter(isShown);
    const x = gap => m.l + (within(gap) - LO) / (HI - LO) * pw;
    const y = v => m.t + (MOST - v) / MOST * ph;
    geom = { W, H, m, pw, ph, x, y, narrow };

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': describe(vis) });
    const grid = el('g');
    for (let v = 0; v <= MOST; v += 30) {
      const yy = Math.round(y(v)) + 0.5;
      grid.append(el('line', { x1: m.l, x2: m.l + pw, y1: yy, y2: yy, class: v === 0 ? 'axisline' : 'gridline' }));
      grid.append(el('text', { x: m.l - 8, y: yy + 4, 'text-anchor': 'end', class: 'tick' }, String(v)));
    }
    for (let g = LO; g <= HI; g += pw >= 520 ? 10 : 20) {
      grid.append(el('line', { x1: x(g), x2: x(g), y1: m.t + ph, y2: m.t + ph + 5, class: 'axisline' }));
      grid.append(el('text', { x: x(g), y: m.t + ph + 19, 'text-anchor': g === LO ? 'start' : g === HI ? 'end' : 'middle', class: 'tick' }, signed(g)));
    }
    grid.append(el('text', { x: m.l - 38, y: 14, class: 'axis-title' }, 'Agg/def bar value'));
    // The axis's name: one line where it fits, two on a narrow chart.
    const xName = ["How far the mob's level is above the level", 'of the target on top of its hate list'];
    if (narrow) xName.forEach((line, i) => grid.append(el('text', { x: m.l + pw, y: H - 19 + 14 * i, 'text-anchor': 'end', class: 'axis-title' }, line)));
    else grid.append(el('text', { x: m.l + pw, y: H - 5, 'text-anchor': 'end', class: 'axis-title' }, xName.join(' ')));
    svg.append(grid);

    for (const s of vis) {
      const g = el('g', { class: 'series', 'data-id': s.id, style: `--c:${s.color}` });
      const pts = [];
      for (let i = 0; i <= 240; i++) { const gap = LO + (HI - LO) * i / 240; pts.push(`${x(gap).toFixed(1)},${y(rule(gap, s.count)).toFixed(1)}`); }
      g.append(el('path', { d: 'M' + pts.join('L'), class: 'measured' }));
      // Bars at the same place drawn as one dot, bigger for more.
      const at = new Map();
      for (const r of s.readings) { const k = `${r.gap} ${r.bar}`; at.set(k, (at.get(k) || 0) + 1); }
      for (const [k, n] of at) {
        const [gap, bar] = k.split(' ').map(Number);
        g.append(el('circle', { cx: x(gap).toFixed(1), cy: y(bar).toFixed(1), r: ((narrow ? 3.8 : 5) + Math.sqrt(n - 1) * 1.5).toFixed(1), class: narrow ? 'reading small' : 'reading' }));
      }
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

  const describe = vis => `The bar against the mob's level less the level on top of its hate list, from ${signed(LO)} to ${signed(HI)}, for ${
    vis.map(s => s.name).join(', ')}. The tables below the chart give the same numbers.`;

  function drawHover() {
    const g = document.getElementById('hover');
    if (!g || !geom) return;
    g.replaceChildren();
    if (state.hover == null) return;
    const { x, y, m, ph } = geom, hx = Math.round(x(state.hover)) + 0.5;
    g.append(el('line', { x1: hx, x2: hx, y1: m.t, y2: m.t + ph, class: 'cross' }));
    for (const s of series) if (isShown(s)) g.append(el('circle', { cx: x(state.hover), cy: y(rule(state.hover, s.count)), r: 4.5, class: 'end', style: `--c:${s.color}` }));
  }

  // The readout at the gap under the pointer: the rule's bar for each count shown.
  function showTip() {
    const tip = $('tip'), plot = $('plot');
    drawHover();
    const docked = getComputedStyle(tip).position === 'static';
    const gap = state.hover;
    plot.setAttribute('aria-valuenow', gap ?? 0);
    if (gap == null) {
      plot.removeAttribute('aria-valuetext');
      tip.hidden = !docked;
      tip.replaceChildren(html('p', 'hint', "Touch or drag across the chart to read the bar at any gap between the mob's level and the level on top."));
      return;
    }
    const table = html('table'), spoken = [];
    for (const s of series) {
      if (!isShown(s)) continue;
      const v = rule(gap, s.count), tr = html('tr');
      tr.append(keyCell('td', s.color), html('td', 'v', String(v)), html('td', 'n', s.name));
      table.append(tr);
      spoken.push(`${s.name} ${v}`);
    }
    const what = gap === 0 ? 'the same level as the one on top' : `${Math.abs(gap)} level${Math.abs(gap) === 1 ? '' : 's'} ${gap > 0 ? 'over' : 'under'} the one on top`;
    tip.replaceChildren(html('h3', '', `The bar, the mob ${what}`), table);
    tip.hidden = false;
    plot.setAttribute('aria-valuetext', `The mob ${what}: ${spoken.join('; ')}`);
    if (!docked && geom) {
      // Parked in the plot's top left corner, which the lines leave empty but for the most on the list; while the
      // crosshair is under that corner it moves to the crosshair's right.
      const hx = geom.x(gap) + 5, w = tip.offsetWidth, corner = geom.m.l + 16;
      const left = hx < corner + w + 24 ? hx + 14 : corner;
      tip.style.transform = `translate(${Math.round(left)}px, ${geom.m.t + 4}px)`;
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

  // ---- Work out a bar ----------------------------------------------------------------------------------------------

  function buildCalculator() {
    for (const id of ['calc-mob', 'calc-count', 'calc-top', 'calc-none']) $(id).oninput = showCalculator;
    showCalculator();
  }

  function showCalculator() {
    const mob = +$('calc-mob').value, count = +$('calc-count').value, top = +$('calc-top').value, none = $('calc-none').checked;
    $('calc-top').disabled = none;
    const out = $('calc-out');
    out.replaceChildren();
    const ok = id => { const f = $(id), v = +f.value; return f.value !== '' && Number.isInteger(v) && v >= +f.min && v <= +f.max; };
    if (!ok('calc-mob') || !ok('calc-count') || (!none && !ok('calc-top'))) {
      out.textContent = `Enter whole numbers: the mob's level and the level of the target on top from ${$('calc-mob').min} to ${$('calc-mob').max}, and from ${$('calc-count').min} to ${$('calc-count').max} targets on its hate list.`;
      return;
    }
    const raw = PER_MEMBER * count + (none ? 0 : PER_LEVEL * (mob - top)), v = rule(none ? null : mob - top, count);
    out.append(html('b', 'big', String(v)), ' is the agg/def bar value it fights at.');
    out.append(html('span', 'sub', none
      ? `${PER_MEMBER} × ${count} target${count === 1 ? '' : 's'} on its hate list, nobody on top.`
      : `${PER_MEMBER} × ${count} target${count === 1 ? '' : 's'} on its hate list ${mob >= top ? '+' : '−'} ${PER_LEVEL} × ${Math.abs(mob - top)} level${Math.abs(mob - top) === 1 ? '' : 's'} = ${raw < 0 ? '−' + -raw : raw}${raw !== v ? `, held to ${v}` : ''}.`));
  }

  // ---- Tables ------------------------------------------------------------------------------------------------------

  function buildTables() {
    // Every bar, test by test, in the order sent; "–" where how many counted and who was on top can't be told.
    const rows = $('readings');
    for (const r of readings) {
      const tr = html('tr');
      // Each target on a line of its own, so a row is as tall as its list needs.
      const list = html('td');
      for (const x of r.members) list.append(html('div', '', `${x.level}${x.player ? '' : ' (pet or mob)'}`));
      const told = r.told;
      tr.append(told ? keyCell('th', colorOf(r.counted), String(r.counted)) : html('th', '', '–'), html('td', '', r.mob), html('td', '', String(r.mobLevel)), list,
        html('td', '', !told ? '–' : r.onTop == null ? 'nobody' : String(r.onTop)), html('td', '', String(r.bar)));
      rows.append(tr);
    }
  }
})();
