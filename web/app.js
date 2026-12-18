const $ = (id) => document.getElementById(id);
const DEFAULT_RULES = $('source').value;
let book = parse_rules(DEFAULT_RULES),
  applied_rules = DEFAULT_RULES,
  mode = '手牌',
  overrides = Object.create(null);
let previous = '',
  hand;
const aliases = new Map([
  ['槓上自摸', '槓摸'],
  ['花上自摸', '花摸'],
]);
const label_for = (name) => aliases.get(name) ?? name.replace(/^獎罰_/, '');
function make(tag, text = '', cls = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
const tile_glyph = (t, side = false) =>
  side ? `${TILE_CODES[t]}-` : t === 31 ? TILE_CODES[t] : GLYPHS[t];
function make_tile(t, action, label, opts = {}) {
  const glyph = opts.back ? BACK_GLYPH : tile_glyph(t, opts.side);
  const cls = ['tile', opts.side ? 'side' : '', opts.back ? 'back' : ''].filter(Boolean).join(' ');
  const el = make('button', glyph, cls);
  el.dataset.suit = t >= 34 ? 4 : suit(t);
  el.dataset.t = t;
  el.title = `${label}${TILE_NAMES[t]} · ${TILE_CODES[t]}`;
  el.setAttribute('aria-label', el.title);
  el.onclick = action;
  return el;
}
function meld_glyphs(group) {
  const tiles = group.shown ?? group.tiles;
  if (!group.open) return `${BACK_GLYPH}${tile_glyph(tiles[1])}${tile_glyph(tiles[2])}${BACK_GLYPH}`;
  return `${tile_glyph(tiles[0], true)}${tiles.slice(1).map((t) => tile_glyph(t)).join('')}`;
}
function change_input(text) {
  previous = $('code').value;
  $('code').value = text;
  render();
}
function add_tile(t) {
  let part = TILE_CODES[t];
  if (t < 34) {
    if (mode === '上') part = `[${rank(t)}${rank(t) + 1}${TILE_CODES[t + 2]}]`;
    if (mode === '碰') part = `[${rank(t)}${rank(t)}${part}]`;
    if (mode === '明槓') part = `[${rank(t)}${rank(t)}${rank(t)}${part}]`;
    if (mode === '暗槓') part = `{${rank(t)}${rank(t)}${rank(t)}${part}}`;
  }
  const raw = $('code').value;
  let current = null;
  try {
    current = parse_hand(raw);
  } catch {}
  let text;
  if (current?.has_slash && t < 34 && (mode !== '手牌' || current.win !== undefined)) {
    text = raw.replace(/\s*[/／]\s*/, ` ${part} / `).trim();
  } else if (!current?.has_slash && t < 34 && mode === '手牌' && current?.size === 16) {
    text = `${raw} / ${part}`.trim();
  } else {
    text = `${raw} ${part}`.trim();
  }
  try {
    parse_hand(text);
    change_input(text);
  } catch (e) {
    $('hint').textContent = e.message;
  }
}
function draw_hand() {
  const { fixed, standing, win, flowers } = hand;
  function remove(type, index) {
    const except = (list) => list.filter((_, i) => i !== index);
    const next_fixed = type === 'fixed' ? except(fixed) : fixed;
    const next_standing = type === 'standing' ? except(standing) : standing;
    const next_win = type === 'win' ? undefined : win;
    const next_flowers = type === 'flower' ? except(flowers) : flowers;
    const groups = next_fixed.map((g) =>
      g.open ? `[${pack_codes(g.shown ?? g.tiles)}]` : `{${pack_codes(g.tiles)}}`,
    );
    change_input(
      [
        pack_codes(next_flowers),
        ...groups,
        pack_codes(next_standing),
        next_win !== undefined ? `/ ${TILE_CODES[next_win]}` : '',
      ]
        .filter(Boolean)
        .join(' ')
        .trim(),
    );
  }
  if (fixed.length || flowers.length) {
    const zone = make('div', '', 'rack-zone front');
    zone.append(make('span', '門前', 'zone-tag'));
    const body = make('div', '', 'zone-body');
    if (flowers.length) {
      const fl = make('div', '', 'chunk flowers');
      for (const [i, t] of flowers.entries())
        fl.append(make_tile(t, () => remove('flower', i), '移除花牌 '));
      body.append(fl);
    }
    for (const [index, group] of fixed.entries()) {
      const el = make('div', '', 'chunk meld');
      const chow = group.open && is_chow(group.tiles);
      const label = !group.open
        ? '移除暗槓 '
        : chow
          ? '移除上牌 '
          : group.tiles.length === 4
            ? '移除明槓 '
            : '移除碰牌 ';
      for (const [j, t] of (group.shown ?? group.tiles).entries()) {
        const opts = !group.open ? { back: j === 0 || j === 3 } : { side: j === 0 };
        el.append(make_tile(t, () => remove('fixed', index), label, opts));
      }
      body.append(el);
    }
    zone.append(body);
    $('rack').append(zone);
  }
  if (standing.length || win !== undefined) {
    const zone = make('div', '', 'rack-zone hand');
    zone.append(make('span', '手牌', 'zone-tag'));
    const body = make('div', '', 'zone-body');
    const st = make('div', '', 'chunk standing');
    for (const [i, t] of standing.entries())
      st.append(make_tile(t, () => remove('standing', i), '移除手牌 '));
    if (win !== undefined) {
      const tile = make_tile(win, () => remove('win', 0), '移除食糊牌 ');
      tile.classList.add('win');
      st.append(tile);
    }
    body.append(st);
    zone.append(body);
    $('rack').append(zone);
  }
  $('count').textContent = `${hand.size} / 17 張 · ${flowers.length} 花`;
  $('hint').textContent =
    hand.size || flowers.length
      ? '門前與手牌分列；紅框者為食糊牌（以「/」分隔）。點選牌張即可移除，副露則整組移除。'
      : '請點選下方牌鍵，或直接輸入牌碼（以「/」分隔食糊牌）。';
  for (const el of $('keys').querySelectorAll('button')) {
    const t = Number(el.dataset.t);
    el.disabled =
      t >= 34
        ? !!hand.counts[t]
        : mode === '上'
          ? t >= 27 || rank(t) > 7 || [t, t + 1, t + 2].some((k) => hand.counts[k] >= 4)
          : hand.counts[t] + (mode === '碰' ? 3 : mode === '手牌' ? 1 : 4) > 4;
  }
}
function draw_row(parent, title, value, detail = '', cls = '') {
  const row = make('div', '', 'row ' + cls),
    text = make('span', title);
  if (detail) text.append(make('small', detail));
  row.append(text, make('b', String(value)));
  $(parent).append(row);
}
function render() {
  const manual = $('only').checked;
  for (const id of ['rack', 'items', 'skipped', 'decomp', 'error', 'count', 'kind', 'bonus', 'waits'])
    $(id).replaceChildren();
  for (const id of ['shape', 'excluded', 'explanation', 'waits']) $(id).hidden = true;
  $('total').textContent = '—';
  $('book').textContent =
    `${book.rules.size} 項番種 · ${applied_rules === DEFAULT_RULES ? '中大麻研番表' : '自訂番表'}`;
  $('undo').disabled = previous === $('code').value;
  $('dealer').disabled = manual || !$('banker').checked;
  $('extra_title').textContent =
    (manual ? '手動計番' : '補充番種') + ` · 已調整 ${Object.keys(overrides).length} 項`;
  try {
    if (!manual) {
      hand = parse_hand($('code').value);
      draw_hand();
      if ($('banker').checked && !$('dealer').checkValidity()) throw Error('連莊須填 0 至 30 之整數。');
    } else {
      $('hint').textContent = '僅計下方所選項目，略去手牌、上方諸項及底番。';
    }
    const opts = {
      base: $('base').checked,
      self: $('self').checked,
      ready: $('ready').checked,
      banker: $('banker').checked,
      seat: $('seat').selectedIndex,
      round: $('round').selectedIndex,
      dealer: Number($('dealer').value),
    };
    const result = manual
      ? score_rules(book, Object.create(null), overrides)
      : calculate(hand, book, opts, overrides);
    $('kind').textContent = manual ? '手動計番' : result.kind === '嚦咕嚦咕' ? '嚦咕' : result.kind;
    $('total').textContent = result.total;
    const normal = result.items.filter((item) => !item.rule.is_bonus);
    const bonuses = result.items.filter((item) => item.rule.is_bonus);
    let current_tier = '';
    const draw_tier = (label) => {
      if (label !== current_tier) {
        current_tier = label;
        $('items').append(make('div', label, 'tier'));
      }
    };
    for (const item of normal) {
      draw_tier(item_tier(item));
      draw_row('items', label_for(item.name), `+${item.points}`, item.detail);
    }
    for (const d of result.deductions) {
      draw_tier('重複扣減');
      const note = d.blocked
        ? `${label_for(d.owner)} 排除 ${label_for(d.name)} 所含之${d.key}`
        : `${label_for(d.owner)}、${label_for(d.name)} 共含此項`;
      draw_row('items', `扣${d.blocked ? '' : '重複'}${d.key}`, `−${d.points}`, note, 'minus');
    }
    if (result.deductions.length) {
      const involved = new Set(result.deductions.flatMap((d) => (d.blocked ? [d.name] : [d.owner, d.name])));
      const shared = normal.filter((item) => involved.has(item.name));
      const sum =
        shared.reduce((n, item) => n + item.points, 0) - result.deductions.reduce((n, d) => n + d.points, 0);
      $('explanation').hidden = false;
      $('explanation').textContent =
        shared.map((item) => `${label_for(item.name)} ${item.points}`).join(' ＋ ') +
        result.deductions.map((d) => ` − ${d.key} ${d.points}`).join('') +
        ` ＝ ${sum} 番（已計入）`;
    }
    if (bonuses.length) {
      $('bonus').textContent = `另計獎罰：${result.bonus > 0 ? '+' : ''}${result.bonus} 底`;
      for (const item of bonuses) {
        draw_tier(item_tier(item));
        draw_row('items', label_for(item.name), item.points + ' 底', item.detail);
      }
    }
    $('excluded').hidden = !result.skipped.length;
    $('excluded_title').textContent = `不另計 · ${result.skipped.length} 項`;
    for (const item of result.skipped)
      draw_row(
        'skipped',
        label_for(item.name),
        '—',
        label_for(item.by) + (item.included ? ' 已包含' : ' 排除'),
      );
    if (!manual) {
      $('shape').hidden = false;
      if (result.kind !== '花糊' && (hand.flowers.length || hand.fixed.length)) {
        const front = make('div', '', 'decomp-sec');
        front.append(make('small', '門前', 'decomp-tag'));
        const frow = make('div', '', 'decomp-row');
        if (hand.flowers.length) frow.append(make('span', hand.flowers.map((t) => tile_glyph(t)).join('')));
        for (const g of hand.fixed) frow.append(make('span', meld_glyphs(g)));
        front.append(frow);
        const back = make('div', '', 'decomp-sec');
        back.append(make('small', '手牌', 'decomp-tag'));
        const list = make('div', '', 'decomp-list');
        for (const groups of result.decomps) {
          const row = make('div', '', 'decomp-row');
          for (const group of groups.slice(hand.fixed.length))
            row.append(make('span', group.map((t) => tile_glyph(t)).join('')));
          list.append(row);
        }
        back.append(list);
        $('decomp').append(front, back);
      } else {
        for (const groups of result.decomps) {
          const row = make('div', '', 'decomp-row');
          for (const group of groups) row.append(make('span', group.map((t) => tile_glyph(t)).join('')));
          $('decomp').append(row);
        }
      }
      if (result.waits.length) {
        $('waits').hidden = false;
        $('waits').textContent = '叫糊：' + result.waits.map((t) => TILE_NAMES[t]).join('、');
      }
    }
  } catch (e) {
    $('error').textContent = e.message;
  }
}
function draw_manual() {
  $('manual').replaceChildren();
  const query = $('search').value.trim();
  for (const rule of book.rules.values()) {
    const { name, value, note, category, max, dark } = rule;
    if (query && ![label_for(name), name, category, note].some((s) => s.includes(query))) continue;
    if (
      !query &&
      !$('all').checked &&
      !$('only').checked &&
      !rule.is_manual &&
      !Object.hasOwn(overrides, name)
    )
      continue;
    const row = make('label', '', 'row'),
      text = make('span', `${label_for(name)} · ${value}`),
      control = make('select');
    row.title = note;
    control.id = `fan_${name}`;
    control.add(new Option(rule.is_manual ? '未選' : '自動', ''));
    for (let n = 1; n <= max; n++) {
      const title =
        max === 1
          ? '計入'
          : rule.is_dealer
            ? n === 1
              ? '無連莊'
              : `連 ${n - 1} 莊`
            : rule.is_tail
              ? `連 ${n} 摸`
              : rule.levels.length > 1
              ? `第 ${n} 級`
              : `× ${n}`;
      control.add(new Option(dark !== undefined ? '明 ' + title : title, String(n)));
      if (dark !== undefined) control.add(new Option('暗 ' + title, `d${n}`));
    }
    const current = overrides[name];
    control.value = Array.isArray(current) ? `d${current.length}` : String(current ?? '');
    control.onchange = () => {
      const val = control.value;
      if (!val) delete overrides[name];
      else overrides[name] = val.startsWith('d') ? Array(Number(val.slice(1))).fill(true) : Number(val);
      render();
    };
    row.append(text, control);
    $('manual').append(row);
  }
}
function reset_adjustments() {
  overrides = Object.create(null);
  $('search').value = '';
  draw_manual();
  render();
}
function set_mode(next) {
  mode = next;
  for (const el of $('modes').children) el.setAttribute('aria-pressed', el.textContent === mode);
  $('modehint').textContent =
    mode === '上' ? '點選順子首張（最小牌）' : mode === '手牌' ? '逐張添入' : '單擊即添整組';
  render();
}
for (const mode of ['手牌', '上', '碰', '明槓', '暗槓']) {
  const el = make('button', mode);
  el.onclick = () => set_mode(mode);
  $('modes').append(el);
}
for (const [i, start] of [0, 9, 18, 27, 34].entries()) {
  $('keys').append(make('b', '萬筒索字花'[i]));
  for (let j = 0; j < 9; j++) {
    const t = start + j;
    $('keys').append(j < [9, 9, 9, 7, 8][i] ? make_tile(t, () => add_tile(t), '加入 ') : make('span'));
  }
}
for (const wind of '東南西北') for (const id of ['seat', 'round']) $(id).add(new Option(wind));
$('adjust').onclick = () => {
  $('extra').open = true;
  $('search').focus();
};
$('only').onchange = () => {
  for (const id of ['code', 'base', 'self', 'ready', 'banker', 'seat', 'round'])
    $(id).disabled = $('only').checked;
  $('keys').parentElement.hidden = $('only').checked;
  draw_manual();
  render();
};
$('search').oninput = draw_manual;
$('all').onchange = draw_manual;
$('reset').onclick = reset_adjustments;
for (const id of ['code', 'base', 'seat', 'round', 'banker', 'dealer', 'self', 'ready']) $(id).oninput = render;
$('code').onbeforeinput = () => {
  previous = $('code').value;
};
$('undo').onclick = () => change_input(previous);
function clear_hand() {
  $('only').checked = false;
  $('only').onchange();
  $('base').checked = $('banker').checked = true;
  $('self').checked = $('ready').checked = false;
  $('seat').selectedIndex = $('round').selectedIndex = 0;
  $('dealer').value = 0;
  change_input('');
  reset_adjustments();
  set_mode('手牌');
}
function deal_random() {
  if ($('only').checked) {
    $('only').checked = false;
    $('only').onchange();
  }
  let next = random_hand();
  for (let i = 0; i < 5 && next === $('code').value; i++) next = random_hand();
  change_input(next);
}
$('random').onclick = deal_random;
$('clear').onclick = clear_hand;
$('edit').onclick = () => $('editor').showModal();
$('close').onclick = () => $('editor').close();
$('restore').onclick = () => {
  $('source').value = DEFAULT_RULES;
  $('rule_error').textContent = '';
};
$('apply').onclick = () => {
  try {
    book = parse_rules($('source').value);
    applied_rules = $('source').value;
    $('rule_error').textContent = '';
    reset_adjustments();
    $('editor').close();
  } catch (e) {
    $('rule_error').textContent = e.message;
  }
};
$('save').onclick = () => {
  const a = make('a');
  a.download = 'rules.mj';
  a.href = URL.createObjectURL(new Blob([$('source').value], { type: 'text/plain;charset=utf-8' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
for (const id of ['load', 'append'])
  $(id).onclick = () => {
    $('file').value = '';
    $('file').dataset.operation = id;
    $('file').click();
  };
$('file').onchange = async () => {
  try {
    const files = [...$('file').files];
    if (!files.length) return;
    if (files.reduce((sum, f) => sum + f.size, 0) > 800000) throw Error('規則檔合計不得逾 800 KB');
    const text = (await Promise.all(files.map((f) => f.text()))).join('\n');
    $('source').value = ($('file').dataset.operation === 'append' ? $('source').value + '\n' : '') + text;
    $('rule_error').textContent = '';
  } catch (e) {
    $('rule_error').textContent = e.message;
  }
};
clear_hand();
deal_random();
previous = $('code').value;
$('undo').disabled = true;
