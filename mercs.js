// The Mercenaries page: loads data/mercs.json and fills in each merc's card. The figures all come from that one file; how close
// the crits seen are to the formula is worked out here, by the mob weapon damage page's steps.
(() => {
  const $ = id => document.getElementById(id);
  // A level 300's agg/def bar is at 150 against any player, so its boost is always the most there is.
  const BOOST = 18, AR_CAP = 3950;
  const arOf = (skill, aao = 0) => Math.floor(skill * (100 + BOOST) / 100) + aao;

  // The AR a crit's damage takes, and the crit's size: the mob weapon damage page's steps, none of these near the damage cap.
  const damageAr = c => Math.min(arOf(c.skill, c.aao), AR_CAP, c.mbs ?? AR_CAP);
  function critOf(c) {
    const mult = 1 + damageAr(c) / 400;
    const low = Math.ceil(c.min * mult), high = Math.max(low, Math.ceil(c.max * mult) - Math.floor(c.ac / 10));
    return Math.floor((high + Math.ceil(c.critBonus * mult) + c.added) * (100 - c.reflect) / 100);
  }

  const nf = n => Math.round(n).toLocaleString('en');
  const pct = (x, digits = 1) => `${(100 * x).toFixed(digits)}%`;
  const NONE = '—';
  const html = (name, cls, ...parts) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    node.append(...parts);
    return node;
  };
  const link = (aoid, text, ql) => {
    const a = html('a', '', text);
    a.href = `https://auno.org/ao/db.php?id=${aoid}${ql ? `&ql=${ql}` : ''}`;
    return a;
  };

  // A figure that's assumed, not measured.
  const starred = text => html('span', 'starred', text, html('span', 'star', '*'));

  // A row: its first cell heads it. A cell is text, or a list of text and elements; `text` has the columns set in words.
  const row = (cells, text) => {
    const tr = html('tr');
    cells.forEach((cell, i) => {
      const td = html(i ? 'td' : 'th', i ? (text.includes(i) ? 'text' : '') : 'words', ...(Array.isArray(cell) ? cell : [cell]));
      if (!i) td.scope = 'row';
      tr.append(td);
    });
    return tr;
  };
  const fill = (id, rows, text = []) => $(id).append(...rows.map(cells => row(cells, text)));
  const table = (heads, rows, text = []) => html('table', 'tbl many',
    html('thead', '', html('tr', '', ...heads.map((h, i) => { const th = html('th', text.includes(i) ? 'text' : '', h); th.scope = 'col'; return th; }))),
    html('tbody', '', ...rows.map(cells => row(cells, text))));

  fetch('data/mercs.json')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(() => {
      $('failed').textContent = location.protocol === 'file:'
        ? 'The figures could not be loaded: this page needs to be opened through a web server, not as a file.'
        : 'The figures could not be loaded.';
      $('failed').hidden = false;
    });

  function init(data) {
    for (const m of data.mercs) card(m);

    const crits = data.mercs.flatMap(m => m.crits);
    const off = Math.max(...crits.map(c => Math.abs(critOf(c) - c.seen)));
    $('crit-fit').textContent = `All ${nf(crits.reduce((n, c) => n + c.times, 0))} crits seen are within ${off} damage of the formula.`;

    fill('proc-tests', data.procTests.map(t => [
      nf(t.nanoResist), nf(t.hits), nf(t.disharmony), nf(t.listed), nf(t.checked),
      t.immune ? 'immune' : nf(t.stun), t.immune ? 'immune' : nf(t.malaise), nf(t.corruption),
    ]));
    const range = e => `${nf(e.value)} (${nf(e.low)}–${nf(e.high)})`;
    fill('evade-tests', data.evadeTests.map(t => [t.mob, range(t.evadeClsC), range(t.dodgeRng), range(t.duckExp), range(t.all)]));

    openLinked();
    addEventListener('hashchange', openLinked);
  }

  // A link that names a merc opens its card. The page goes there again, since the cards fill in after it first did.
  function openLinked() {
    const linked = location.hash && $(location.hash.slice(1));
    if (!linked) return;
    if (linked.matches('.dossier')) linked.open = true;
    linked.scrollIntoView();
  }

  function card(m) {
    const part = name => $(m.id).querySelector(`[data-part="${name}"]`);
    stats(m, part('stats'));

    const procs = m.attacks.some(a => a.procPercent);
    part('attacks').append(table(['Attack', 'Base damage', 'Attack / recharge', 'Type', 'Skill', ...(procs ? ['Proc chance'] : [])], m.attacks.map(a => [
      // A mob's own attack is at its level's QL. A held weapon has a QL of its own, and may be one of two.
      a.mbs ? [a.instead ? 'or ' : '', link(a.aoid, a.name), `, with MBS ${nf(a.mbs)}`] : [link(a.aoid, a.name, m.level)],
      `${nf(a.min)}–${nf(a.max)} (${a.critBonus})`, a.speedAssumed ? [starred(`${a.attack} / ${a.recharge} s`)] : `${a.attack} / ${a.recharge} s`, a.type, a.skill,
      ...(procs ? [a.procPercent ? `${a.procPercent}%` : NONE] : []),
    ]), [3, 4]));

    if (m.buffs.length) part('buffs').append(table(['Nano', 'Effect', 'Lasts', 'Cast chance', 'Uptime'], m.buffs.map(b => [
      // Below 90% health, where nearly all of a fight is. The file has above it too.
      [link(b.aoid, b.name)], b.effect, `${b.seconds} s`, pct(b.below90.casts / b.below90.chances, 0), `${b.below90.up}%`,
    ]), [1]));
    if (m.procs.length) part('procs').append(table(['Nano', 'When', 'Effect'], m.procs.map(p => [[link(p.aoid, p.name)], p.when, p.effect]), [1, 2]));
    if (m.area.length) part('area').append(table(['Nano', 'When', 'Within', 'Effect'], m.area.map(a => [[link(a.aoid, a.name)], a.when, `${a.meters} m`, a.effect]), [1, 3]));
  }

  // The four lists at the top of a card. A figure that's assumed for this merc gets a star.
  function stats(m, box) {
    const guessed = key => m.assumed.some(a => key === a || key.startsWith(`${a}.`));
    const figure = (value, key) => {
      const text = typeof value === 'number' ? nf(value) : value;
      return key && guessed(key) ? starred(text) : text;
    };
    const list = (title, rows) => box.append(html('div', '', html('h3', '', title),
      html('dl', '', ...rows.map(([name, value, key]) => html('div', '', html('dt', '', name), html('dd', '', figure(value, key)))))));

    list('Mob', [
      ['Level', m.level], ['Max Health', m.health], ['Melee Init.', m.inits.melee], ['Ranged Init.', m.inits.ranged],
      ['Physical Init.', m.inits.physical], ['Nano C. Init.', m.inits.nano],
    ]);
    const { martialArts, oneHandBlunt } = m.skills;
    // Martial Arts is exact, from crits. 1h Blunt is an estimate, from how often his weapon landed, so its AR is to the nearest 100.
    list('Offense', [
      ['Martial Arts', martialArts], ['Martial Arts AR (+18%)', arOf(martialArts)],
      ...(oneHandBlunt ? [['1h Blunt', `~${nf(oneHandBlunt)}`], ['1h Blunt AR (+18%)', `~${nf(Math.round(arOf(oneHandBlunt) / 100) * 100)}`]] : []),
      ['Swings per minute', m.swingsPerMinute],
    ]);
    const { holds, initDebuffs, drains } = m.resists;
    list('Defense', [
      ...[['Evade-ClsC', 'evadeClsC'], ['Dodge-Rng', 'dodgeRng'], ['Duck-Exp', 'duckExp'], ['Nano Resist', 'nanoResist']].map(([name, key]) => [name, m[key], key]),
      ['Resists stuns, roots, snares and charms', `${holds}%`, 'resists'], ['Resists init debuffs', `${initDebuffs}%`, 'resists'],
      ['Resists Deprive and Ransack', `${drains}%`, 'resists'],
    ]);
    list('AC', Object.entries(m.ac).map(([type, ac]) => [type[0].toUpperCase() + type.slice(1), ac, `ac.${type}`]));
  }

})();
