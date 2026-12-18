const range = (n) => Array.from({ length: n }, (_, i) => i);
const suit = (t) => Math.floor(t / 9);
const rank = (t) => (t % 9) + 1;
const unique = (xs) => [...new Set(xs)];
const sorted_tiles = (xs) => [...xs].sort((a, b) => a - b);
const is_terminal = (t) => t < 27 && (rank(t) === 1 || rank(t) === 9);
const is_chow = (g) => g.length === 3 && g[0] !== g[1];
const is_run = (g) =>
   g.length === 3 &&
   g[0] < 27 &&
   suit(g[0]) === suit(g[2]) &&
   g[1] === g[0] + 1 &&
   g[2] === g[0] + 2;
const TILE_CODES = range(42).map((t) => (t >= 34 ? `${t - 33}q` : `${rank(t)}${"mpsf"[suit(t)]}`));
const CN_NUMS = "一二三四五六七八九";
const TILE_NAMES = range(42).map((t) =>
   t >= 27
      ? "東南西北中發白春夏秋冬梅蘭菊竹"[t - 27]
      : `${CN_NUMS[rank(t) - 1]}${"萬筒索"[suit(t)]}`,
);
const GLYPHS = range(42).map((t) =>
   String.fromCodePoint(
      0x1f000 +
         (t < 34
            ? [7, 25, 16, 0][suit(t)] + rank(t) - 1
            : [38, 39, 40, 41, 34, 35, 37, 36][t - 34]),
   ),
);
const BACK_GLYPH = String.fromCodePoint(0x1f02b);

function pack_codes(tiles) {
   const out = [];
   for (let i = 0; i < tiles.length; ) {
      const unit = tiles[i] >= 34 ? "q" : "mpsf"[suit(tiles[i])];
      let digits = "";
      while (i < tiles.length && (tiles[i] >= 34 ? "q" : "mpsf"[suit(tiles[i])]) === unit) {
         digits += tiles[i] >= 34 ? tiles[i] - 33 : rank(tiles[i]);
         i++;
      }
      out.push(digits + unit);
   }
   return out.join(" ");
}

function parse_hand(input) {
   if (input.length > 300) throw Error("牌碼過長");
   const before = [],
      after = [],
      flowers = [],
      fixed = [],
      counts = Array(42).fill(0);
   let group = null,
      close = "",
      has_slash = false;
   const text = input.normalize("NFKC").toLowerCase().replace(/[︎️]/g, "");
   function add(t) {
      if (++counts[t] > (t < 34 ? 4 : 1)) throw Error(`${TILE_NAMES[t]}逾可用張數上限`);
      if (t >= 34 && group) throw Error("花牌須置於括號之外");
      if (group) group.push(t);
      else if (t >= 34) flowers.push(t);
      else if (has_slash) {
         if (after.length) throw Error("「/」之後僅可置食糊牌一張");
         after.push(t);
      } else before.push(t);
   }
   for (let i = 0; i < text.length;) {
      const c = String.fromCodePoint(text.codePointAt(i));
      i += c.length;
      if (/[\s,、]/.test(c)) continue;
      if (c === "/") {
         if (group) throw Error("「/」須置於面子括號之外");
         if (has_slash) throw Error("僅可以單一「/」分隔食糊牌");
         has_slash = true;
         continue;
      }
      if (c === "[" || c === "{") {
         if (group) throw Error("面子括號不得重疊");
         if (has_slash) throw Error("副露及槓須置於「/」之前");
         close = c === "[" ? "]" : "}";
         group = [];
         continue;
      }
      if (c === "]" || c === "}") {
         if (!group || c !== close) throw Error("面子括號未能配對");
         const tiles = sorted_tiles(group);
         const same = unique(tiles).length === 1;
         if (
            c === "}"
               ? !(same && tiles.length === 4)
               : !(is_run(tiles) || (same && [3, 4].includes(tiles.length)))
         )
            throw Error("副露請用 [123m]、[111p] 或 [1111s]，暗槓請用 {1111s}");
         fixed.push({
            tiles,
            shown: [group[0], ...sorted_tiles(group.slice(1))],
            open: c === "]",
         });
         group = null;
         continue;
      }
      if (GLYPHS.includes(c)) {
         add(GLYPHS.indexOf(c));
         continue;
      }
      if (TILE_NAMES.includes(c)) {
         add(TILE_NAMES.indexOf(c));
         continue;
      }
      const is_num = (ch) => Boolean(ch) && (/\d/.test(ch) || CN_NUMS.includes(ch));
      if (!is_num(c)) throw Error(`第 ${i} 字「${c}」並非有效牌碼`);
      const start = i - 1;
      while (is_num(text[i])) i++;
      const digits = text.slice(start, i),
         code = text[i++];
      const family = ["mwvn萬", "ptcd筒", "sb索", "fhz字", "q*花"].findIndex((s) =>
         s.includes(code),
      );
      if (family < 0) throw Error(`「${digits}」之後須附 m、p、s、f、z 或 q`);
      for (const char of digits) {
         let n = CN_NUMS.includes(char) ? CN_NUMS.indexOf(char) + 1 : Number(char);
         if (!n || n > [9, 9, 9, 7, 8][family]) throw Error(`港式麻雀無「${char}${code}」此牌`);
         if (code === "z" && n >= 5) n = 12 - n;
         add([0, 9, 18, 27, 34][family] + n - 1);
      }
   }
   if (group) throw Error(`面子未竟，請補上「${close}」`);
   if (fixed.length > 5) throw Error("副露及槓至多五組");
   const loose = [...before, ...after];
   const size = loose.length + fixed.length * 3;
   const win = has_slash ? after[0] : size === 17 ? loose.at(-1) : undefined;
   const standing = win === undefined ? before : loose.slice(0, -1);
   return {
      loose,
      standing,
      flowers,
      fixed,
      counts,
      win,
      has_slash,
      size,
   };
}

function* choose(xs, n, start = 0) {
   if (!n) {
      yield [];
      return;
   }
   for (let i = start; i <= xs.length - n; i++)
      for (const rest of choose(xs, n - 1, i + 1)) yield [xs[i], ...rest];
}

// 從最小牌開始：它只能是刻子、順子首張或眼。枚舉所有拆法而非貪心選第一種。
function* split_tiles(tiles, groups = [], eye = null) {
   if (!tiles.length) {
      if (eye !== null) yield { groups, eye };
      return;
   }
   const t = tiles[0];
   if (eye === null && tiles[1] === t) yield* split_tiles(tiles.slice(2), groups, t);
   if (tiles[2] === t) yield* split_tiles(tiles.slice(3), [...groups, [t, t, t]], eye);
   if (t < 27 && rank(t) <= 7 && tiles.includes(t + 1) && tiles.includes(t + 2)) {
      const rest = tiles.slice(1);
      rest.splice(rest.indexOf(t + 1), 1);
      rest.splice(rest.indexOf(t + 2), 1);
      yield* split_tiles(rest, [...groups, [t, t + 1, t + 2]], eye);
   }
}

const ORPHANS = range(34).filter((t) => is_terminal(t) || t >= 27);
function get_special(tiles, has_fixed = false) {
   const distinct = unique(tiles);
   const is_orphan = ORPHANS.every((t) => distinct.includes(t));
   if (tiles.length !== 17) return "";
   const counts = distinct.map((t) => tiles.filter((x) => x === t).length);
   if (!has_fixed && !counts.includes(1) && counts.filter((n) => n === 3).length === 1)
      return "嚦咕嚦咕";
   if (distinct.length === 16) {
      const numbers = distinct.filter((t) => t < 27);
      if (
         numbers.length === 9 &&
         numbers.every((t, i) => !i || suit(t) !== suit(numbers[i - 1]) || t - numbers[i - 1] >= 3)
      )
         return "十六不搭";
   }
   if (is_orphan) {
      const rest = [...tiles];
      for (const t of ORPHANS) rest.splice(rest.indexOf(t), 1);
      if (
         rest.some((t, i) => {
            const meld = rest.filter((_, j) => j !== i);
            return ORPHANS.includes(t) && (is_run(meld) || unique(meld).length === 1);
         })
      )
         return "十三么";
   }
   return "";
}

function find_waits(hand, special = "") {
   const before = hand.loose.slice(0, -1);
   const kongs = special ? hand.fixed.flatMap((g) => g.tiles.slice(0, 3)) : [];
   return range(34).filter((t) => {
      if (hand.counts[t] === 4 && t !== hand.win) return false;
      const tiles = sorted_tiles([...before, ...kongs, t]);
      return special
         ? get_special(tiles, hand.fixed.length > 0) === special
         : !split_tiles(tiles).next().done;
   });
}

// 每種番內只可使用同一面子一次；同樣組數時優先暗組。
function count_sets(groups, length, predicate, is_dark = (g) => !g.open) {
   const candidates = [...choose(groups, length)].filter((set) =>
      predicate(set.map((g) => g.tiles[0]).sort((a, b) => a - b)),
   );
   const flags = (set) => set.every(is_dark);
   const result = candidates.map((set) => [flags(set)]);
   if (length === 2)
      for (const [a, b] of choose(candidates, 2)) {
         if (a.every((g) => !b.includes(g))) result.push([flags(a), flags(b)]);
      }
   return (
      result.sort(
         (a, b) => b.length - a.length || b.filter(Boolean).length - a.filter(Boolean).length,
      )[0] ?? []
   );
}
const is_consecutive = (ts) => ts.every((t, i) => t === ts[0] + i);
const is_step = (rs) => [1, 2].some((d) => rs.every((r, i) => r === rs[0] + i * d));
const same_suit = (ts) => suit(ts[0]) === suit(ts.at(-1));
const same_rank = (ts) =>
   unique(ts.map(rank)).length === 1 && unique(ts.map(suit)).length === ts.length;
const has_chain = (ts, n) =>
   [...choose(sorted_tiles(ts), n)].some((xs) => same_suit(xs) && is_consecutive(xs));

function get_common(hand, options) {
   const { flowers, fixed, loose } = hand;
   const tiles = [...loose, ...fixed.flatMap((g) => g.tiles)];
   const numbers = tiles.filter((t) => t < 27),
      suits = unique(numbers.map(suit));
   const no_honor = numbers.length === tiles.length;
   const full = [34, 38].filter((start) => range(4).every((i) => flowers.includes(start + i)));
   const remaining = flowers.filter((t) => !full.some((start) => t >= start && t < start + 4));
   const proper = remaining.filter((t) => (t - 34) % 4 === options.seat).length;
   const concealed = fixed.every((g) => !g.open || g.tiles.length === 4);
   const total_kongs = fixed.filter((g) => g.tiles.length === 4).length;
   return Object.assign(Object.create(null), {
      底: options.base,
      莊家: options.banker ? options.dealer + 1 : 0,
      自摸: options.self,
      門前清: concealed,
      叮: options.ready,
      無花: !flowers.length,
      正花: proper,
      爛花: remaining.length - proper,
      一台花: full.length,
      八仙過海: hand.size < 17 && full.length === 2,
      六花不正: hand.size < 17 && flowers.length === 6 && !proper && !full.length,
      無字: no_honor,
      字一色: !numbers.length,
      混一色: suits.length === 1 && !no_honor,
      清一色: suits.length === 1 && no_honor,
      缺一門: suits.length === 2 && no_honor,
      斷么九: no_honor && !numbers.some(is_terminal),
      缺五: no_honor && numbers.every((t) => rank(t) !== 5),
      推不倒: tiles.every((t) =>
         [9, 10, 11, 12, 13, 16, 17, 19, 21, 22, 23, 25, 26, 33].includes(t),
      ),
      綠一色: tiles.every((t) => [19, 20, 21, 23, 25, 32].includes(t)) ? (no_honor ? 2 : 1) : 0,
      藍一色: tiles.every((t) => [16, 27, 28, 29, 30, 33].includes(t))
         ? numbers.length
            ? 1
            : 2
         : 0,
      大於五: no_honor && numbers.every((t) => rank(t) > 5),
      小於五: no_honor && numbers.every((t) => rank(t) < 5),
      明槓: total_kongs === 1 && fixed.some((g) => g.tiles.length === 4 && g.open) ? 1 : 0,
      暗槓: total_kongs === 1 && fixed.some((g) => !g.open) ? 1 : 0,
      兩槓子: total_kongs === 2,
      三槓子: total_kongs === 3,
      四槓子: total_kongs === 4,
      五槓子: total_kongs === 5,
   });
}

function get_special_facts(hand, kind, waits, options, all_tiles = sorted_tiles(hand.loose)) {
   const tiles = unique(all_tiles);
   const count_of = (t) => all_tiles.filter((x) => x === t).length;
   const is_258 = (t) => t < 27 && [2, 5, 8].includes(rank(t));
   const facts = { [kind]: true, 獨獨: waits.length === 1 };
   if (kind === "嚦咕嚦咕") {
      const nums = tiles.filter((t) => t < 27);
      const has_5 = unique(tiles.map((t) => (t >= 31 ? 4 : suit(t)))).length === 5;
      const both_fl = hand.flowers.some((t) => t < 38) && hand.flowers.some((t) => t >= 38);
      facts.八飛嚦咕 = hand.counts[hand.win] === 3 && waits.length === 8;
      facts.將眼 = tiles
         .filter(is_258)
         .reduce((sum, t) => sum + (count_of(t) % 2 === 0 ? count_of(t) / 2 : 0), 0);
      facts.四歸一 = tiles
         .filter((t) => count_of(t) === 4)
         .map((t) => t !== hand.win || options.self);
      facts.通天清龍 =
         tiles.length === 8 && nums.length === 8 && same_suit(nums) && is_consecutive(nums);
      const by_rank = [...nums].sort((a, b) => rank(a) - rank(b));
      facts.通天雜龍 =
         tiles.length === 8 &&
         nums.length === 8 &&
         is_consecutive(by_rank.map(rank)) &&
         by_rank.every((t, i) => !i || suit(t) !== suit(by_rank[i - 1])) &&
         [0, 1, 2].every((s) => by_rank.filter((t) => suit(t) === s).length >= 2);
      const avail = Array(27).fill(0);
      for (const t of nums) avail[t] = Math.floor(count_of(t) / 2);
      const run_pts = [0, 0, 0, 5, 10, 20, 40, 80];
      const run_cands = [];
      for (const s of [0, 1, 2])
         for (const len of [7, 6, 5, 4, 3])
            for (let st = s * 9; st <= s * 9 + 9 - len; st++) {
               const xs = range(len).map((k) => st + k);
               if (
                  xs.every((t) => avail[t] >= 1) &&
                  xs.slice(1, -1).every((t) => count_of(t) !== 3)
               )
                  run_cands.push({ xs, len, pts: run_pts[len] });
            }
      let best_runs = { score: 0, picked: [] };
      const pick_runs = (idx, rem, picked, score) => {
         if (score > best_runs.score) best_runs = { score, picked };
         for (let i = idx; i < run_cands.length; i++) {
            const { xs, len, pts } = run_cands[i];
            if (xs.every((t) => rem[t] >= 1)) {
               const next = [...rem];
               for (const t of xs) next[t]--;
               pick_runs(i, next, [...picked, len], score + pts);
            }
         }
      };
      pick_runs(0, avail, [], 0);
      for (const n of [3, 4, 5, 6, 7])
         facts["〇一二三四五六七"[n] + "連對"] = best_runs.picked.filter((x) => x === n).length;
      facts.五門齊嚦咕 = has_5;
      facts.七門齊嚦咕 = has_5 && both_fl;
      facts.三元嚦咕 = [31, 32, 33].every((t) => tiles.includes(t));
      facts.四喜嚦咕 = [27, 28, 29, 30].every((t) => tiles.includes(t));
   } else {
      facts[kind + kind.slice(0, 2) + "飛"] =
         kind === "十三么" ? ORPHANS.every((t) => waits.includes(t)) : waits.length === 16;
      if (kind === "十六不搭") {
         facts.將眼 = tiles
            .filter(is_258)
            .reduce((sum, t) => sum + (count_of(t) % 2 === 0 ? count_of(t) / 2 : 0), 0);
         const sets = range(3).map((s) =>
            tiles
               .filter((t) => suit(t) === s)
               .map(rank)
               .join(""),
         );
         facts.不搭三相逢 = unique(sets).length === 1;
         facts.不搭雜龍 = sets.sort().join("") === "147258369";
      } else if (all_tiles.length === 17) {
         const rest = [...all_tiles];
         for (const t of ORPHANS) rest.splice(rest.indexOf(t), 1);
         let meld;
         for (let i = 0; i < rest.length; i++) {
            const m = rest.filter((_, j) => j !== i);
            if (ORPHANS.includes(rest[i]) && (is_run(m) || unique(m).length === 1)) {
               meld = m;
               break;
            }
         }
         facts.十三混么 = !!meld && is_run(meld) && meld.some(is_terminal);
         facts.十三花么 = !!meld && unique(meld).length === 1 && ORPHANS.includes(meld[0]);
         if (meld && unique(meld).length === 1 && meld[0] >= 27) {
            if (meld[0] >= 31) facts.三元牌 = 1;
            else {
               const w = meld[0] - 27;
               facts[
                  w === options.seat && w === options.round
                     ? "連風牌"
                     : w === options.seat || w === options.round
                       ? "正風牌"
                       : "爛風牌"
               ] = 1;
            }
         }
      }
   }
   return facts;
}

function get_basic(hand, options, groups, eye, winner, waits) {
   const chows = groups.filter((g) => is_chow(g.tiles));
   const pungs = groups.filter((g) => !is_chow(g.tiles));
   const eye_group = { tiles: [eye, eye], open: false };
   const all = [...groups, eye_group];
   const is_dark = (g) => !g.open && (options.self || g !== (winner ?? eye_group));
   const winds = pungs.filter((g) => g.tiles[0] >= 27 && g.tiles[0] < 31);
   const dragons = pungs.filter((g) => g.tiles[0] >= 31);
   const nums = pungs.filter((g) => g.tiles[0] < 27);
   const n_kong = pungs.filter((g) => g.tiles.length === 4).length;
   const n_dark = pungs.filter((g) => g.tiles.length === 4 || is_dark(g)).length;
   const is_eye = winner === null;
   const narrow =
      is_eye ||
      (is_chow(winner.tiles) &&
         (winner.tiles[1] === hand.win ||
            (rank(winner.tiles[0]) === 1 && rank(hand.win) === 3) ||
            (rank(winner.tiles[0]) === 7 && rank(hand.win) === 7)));
   const single = narrow && waits.length === 1;
   const exposed = groups.every((g) => g.open);
   const family = (t) => (t >= 31 ? 4 : suit(t));
   const is_five = unique(all.map((g) => family(g.tiles[0]))).length === 5;
   const big = unique(groups.map((g) => family(g.tiles[0]))).length === 5;
   const both_flowers = hand.flowers.some((t) => t < 38) && hand.flowers.some((t) => t >= 38);
   const has_honor = all.some((g) => g.tiles[0] >= 27);
   const outside = all.every((g) => g.tiles.some((t) => is_terminal(t) || t >= 27));
   const num_groups = all.filter((g) => g.tiles[0] < 27);
   const shared_ranks = range(9).filter((r) =>
      num_groups.every((g) => g.tiles.some((t) => rank(t) === r + 1)),
   ).length;
   const facts = {
      平糊: chows.length === 5,
      對對糊: !chows.length,
      將眼: eye < 27 && [2, 5, 8].includes(rank(eye)),
      對碰: !is_eye && !is_chow(winner.tiles),
      獨獨: single,
      假獨: narrow && !single,
      全求人: exposed && !n_kong && single && !options.self,
      半求人: exposed && !n_kong && single && options.self,
      爛風牌: winds.filter(
         (g) => g.tiles[0] - 27 !== options.seat && g.tiles[0] - 27 !== options.round,
      ).length,
      正風牌: winds.filter(
         (g) => (g.tiles[0] - 27 === options.seat) !== (g.tiles[0] - 27 === options.round),
      ).length,
      連風牌: winds.filter(
         (g) => g.tiles[0] - 27 === options.seat && g.tiles[0] - 27 === options.round,
      ).length,
      三元牌: dragons.length,
      小三風: winds.length === 2 && eye >= 27 && eye < 31,
      大三風: winds.length >= 3,
      小四喜: winds.length === 3 && eye >= 27 && eye < 31,
      大四喜: winds.length === 4,
      小三元: dragons.length === 2 && eye >= 31,
      大三元: dragons.length === 3,
      小五門齊: is_five && !big,
      大五門齊: big,
      小七門齊: is_five && !big && both_flowers,
      大七門齊: big && both_flowers,
      混帶么: outside && has_honor,
      全帶么: outside && !has_honor,
      花么: outside && has_honor && !!nums.length && !chows.length,
      清么: outside && !has_honor && !chows.length,
      混滿庭芳: has_honor && num_groups.length ? shared_ranks : 0,
      純滿庭芳: !has_honor && shared_ranks > 0,
   };
   const labels = "〇一二三四五六";
   if (n_dark >= 2) facts[(n_dark === 2 ? "兩" : labels[n_dark]) + "暗刻"] = true;
   const triplets = nums.map((g) => g.tiles[0]);
   const consecutive = (ts) => same_suit(ts) && is_consecutive(ts);
   facts.兩連刻 = count_sets(nums, 2, consecutive).length;
   facts.兩同刻 = count_sets(nums, 2, same_rank).length;
   facts.大三色同刻 = [...choose(triplets, 3)].some(same_rank);
   facts.小三色同刻 = eye < 27 && [...choose(triplets, 2)].some((ts) => same_rank([...ts, eye]));
   for (const n of [3, 4, 5, 6]) {
      if (n < 6) facts["大" + labels[n] + "連刻"] = has_chain(triplets, n);
      facts["小" + labels[n] + "連刻"] =
         eye < 27 &&
         [...choose(triplets, n - 1)].some((ts) => consecutive(sorted_tiles([...ts, eye])));
   }
   const mixed_consec = (ts) =>
      unique(ts.map(suit)).length === 3 && is_consecutive(sorted_tiles(ts.map(rank)));
   const tri_cands = [
      ...[...choose(nums, 3)]
         .filter((gs) => mixed_consec(gs.map((g) => g.tiles[0])))
         .map((gs) => ({ gs, big: 1 })),
      ...(eye < 27
         ? [...choose(nums, 2)]
              .filter((gs) => mixed_consec([...gs.map((g) => g.tiles[0]), eye]))
              .map((gs) => ({ gs, big: 0 }))
         : []),
   ];
   let best_mc = [0, 0, 0];
   const search_mc = (idx, used, b, s) => {
      const val = b * 15 + s * 10;
      if (val > best_mc[0]) best_mc = [val, b, s];
      for (let i = idx; i < tri_cands.length; i++) {
         const { gs, big } = tri_cands[i];
         if (gs.every((g) => !used.includes(g)))
            search_mc(i + 1, [...used, ...gs], b + big, s + (1 - big));
      }
   };
   search_mc(0, [], 0, 0);
   facts.大三色連刻 = best_mc[1];
   facts.小三色連刻 = best_mc[2];
   facts.老少碰 = count_sets(nums, 2, ([a, b]) => b - a === 8 && suit(a) === suit(b)).length;
   const four_entries = range(34)
      .filter((t) => hand.counts[t] === 4)
      .map((t) => ({ t, gs: all.filter((g) => g.tiles.includes(t)) }))
      .filter(({ gs }) => gs.length > 1);
   const dark_four = ({ gs }) => gs.every(is_dark);
   const eight_ways = [...choose(four_entries, 2)].filter(([{ gs: a }, { gs: b }]) => {
      const u = unique([...a, ...b]);
      return u.length === 3 && !u.includes(eye_group);
   });
   const best_eight = eight_ways.find((pair) => pair.every(dark_four)) ?? eight_ways[0];
   const used_in_eight = best_eight ? new Set(best_eight.map((e) => e.t)) : new Set();
   if (best_eight) facts.八歸三 = [best_eight.every(dark_four)];
   facts.四歸一 = four_entries
      .filter((e) => e.gs.length === 2 && !used_in_eight.has(e.t))
      .map(dark_four);
   facts.四歸三 = four_entries.filter((e) => e.gs.length === 3).map(dark_four);
   const four_fours = four_entries.filter((e) => e.gs.length === 4);
   facts.四歸四 = four_fours.map(dark_four);
   const chow_buckets = unique(chows.map((g) => g.tiles[0])).map((t) =>
      chows.filter((g) => g.tiles[0] === t).sort((a, b) => Number(!is_dark(a)) - Number(!is_dark(b))),
   );
   const four_b = chow_buckets.find((b) => b.length === 4);
   const three_b = chow_buckets.find((b) => b.length === 3);
   const two_bs = chow_buckets.filter((b) => b.length === 2);
   if (four_b) facts.四般高 = [four_b.every(is_dark)];
   if (three_b) facts.三般高 = [three_b.every(is_dark)];
   if (two_bs.length === 2) facts.雙般高 = [two_bs.flat().every(is_dark)];
   else if (two_bs.length === 1) facts.一般高 = [two_bs[0].every(is_dark)];
   const sets = (n, check) => count_sets(chows, n, check, is_dark);
   const tri_sets = [...choose(chows, 3)].filter((set) =>
      same_rank(set.map((g) => g.tiles[0])),
   );
   if (tri_sets.length) {
      let best_tri = null;
      for (const tri of tri_sets) {
         const t_dark = tri.every(is_dark);
         const rem = count_sets(
            chows.filter((g) => !tri.includes(g)),
            2,
            same_rank,
            is_dark,
         );
         const score = (t_dark ? 15 : 10) + rem.reduce((s, d) => s + (d ? 5 : 3), 0);
         if (!best_tri || score > best_tri.score) best_tri = { t_dark, rem, score };
      }
      facts.三相逢 = [best_tri.t_dark];
      facts.相逢 = best_tri.rem;
   } else {
      facts.三相逢 = [];
      facts.相逢 = sets(2, same_rank);
   }
   facts.全相逢 =
      chows.length === 5 &&
      chows.every((g) => chows.some((h) => g !== h && rank(h.tiles[0]) === rank(g.tiles[0])));
   const pure_step = (d) => (ts) => same_suit(ts) && ts.every((t, i) => t === ts[0] + i * d);
   const mixed_step = (d) => (ts) => {
      const by_r = [...ts].sort((a, b) => rank(a) - rank(b));
      return (
         unique(by_r.map(suit)).length === 3 &&
         by_r.every(
            (t, i) =>
               !i ||
               (rank(t) === rank(by_r[i - 1]) + d &&
                  suit(t) !== suit(by_r[i - 1]) &&
                  (i < 2 || suit(t) !== suit(by_r[i - 2]))),
         )
      );
   };
   facts.清三步高 = sets(3, pure_step(1));
   facts.清四步高 = sets(4, pure_step(1));
   facts.清五步高 = sets(5, pure_step(1));
   facts.雜三步高 = sets(3, mixed_step(1));
   facts.雜四步高 = sets(4, mixed_step(1));
   facts.雜五步高 = sets(5, mixed_step(1));
   facts.清連環套 = sets(3, pure_step(2));
   facts.清金門橋 = sets(4, pure_step(2));
   facts.雜連環套 = sets(3, mixed_step(2));
   facts.雜金門橋 = sets(4, mixed_step(2));
   const chow_ranks = chows.map((g) => rank(g.tiles[0])).sort((a, b) => a - b);
   facts.全步高 =
      chows.length === 5 &&
      is_consecutive(chow_ranks) &&
      !facts.清五步高.length &&
      !facts.雜五步高.length;
   const three_suits = (ts) => unique(ts.map(suit)).length === 3;
   facts.連六 = sets(2, (ts) => same_suit(ts) && ts[1] - ts[0] === 3);
   facts.雜龍 = sets(3, (ts) => three_suits(ts) && sorted_tiles(ts.map(rank)).join("") === "147");
   facts.清龍 = sets(3, (ts) => same_suit(ts) && ts.map(rank).join("") === "147");
   facts.老少上 = sets(2, (ts) => same_suit(ts) && ts[1] - ts[0] === 6);
   const identical = (ts) => ts[0] === ts.at(-1);
   if (!hand.fixed.length && !has_honor && same_suit(sorted_tiles(hand.loose))) {
      const base = suit(eye) * 9;
      const pattern = [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8];
      const rest = hand.loose.map((t) => t - base);
      if (pattern.every((t) => rest.includes(t) && rest.splice(rest.indexOf(t), 1).length)) {
         facts.九子連環 = rest.some((_, i) => {
            const three = sorted_tiles(rest.filter((_, j) => j !== i));
            return identical(three) || is_run(three);
         });
         facts.九子連環九飛 = facts.九子連環 && waits.length === 9;
      }
   }
   return facts;
}

const row_key = (row) => row.map((g) => g.join(",")).join("|");
function tenpai_row(fixed, groups, eye, w, idx) {
   const cmp = (a, b) => a[0] - b[0] || (a[1] ?? 0) - (b[1] ?? 0) || (a[2] ?? 0) - (b[2] ?? 0);
   if (idx < 0) return [...fixed.map((g) => g.tiles), ...[...groups].sort(cmp), [eye]];
   const rem = [...groups[idx]];
   rem.splice(rem.indexOf(w), 1);
   const melds = groups.filter((_, i) => i !== idx).sort(cmp);
   const pairs = rem[0] === rem[1] ? [[eye, eye], rem].sort(cmp) : [[eye, eye]];
   const tail = rem[0] === rem[1] ? [] : [rem];
   return [...fixed.map((g) => g.tiles), ...melds, ...pairs, ...tail];
}

function special_tenpai_row(fixed, before, kind) {
   const chunks = [];
   const singles = [];
   if (kind === "嚦咕嚦咕") {
      for (const t of unique(before)) {
         const n = before.filter((x) => x === t).length;
         if (n === 4) chunks.push([t, t], [t, t]);
         else if (n === 1) singles.push([t]);
         else chunks.push(Array(n).fill(t));
      }
   } else if (before.length) {
      chunks.push(before);
   }
   return [...fixed.map((g) => g.tiles), ...chunks, ...singles];
}

function collect_tenpai(hand, can_special, first_row) {
   const before = sorted_tiles(hand.loose.slice(0, -1));
   const kongs = can_special ? hand.fixed.flatMap((g) => g.tiles.slice(0, 3)) : [];
   const waits = [];
   const seen = new Map();
   if (first_row) seen.set(row_key(first_row), first_row);
   const candidates = range(34).filter((t) => !(hand.counts[t] === 4 && t !== hand.win));
   const ordered = [hand.win, ...candidates.filter((t) => t !== hand.win)];
   for (const w of ordered) {
      let matched = false;
      if (can_special) {
         const sp = get_special(sorted_tiles([...before, ...kongs, w]), hand.fixed.length > 0);
         if (sp) {
            matched = true;
            const row = special_tenpai_row(hand.fixed, before, sp);
            const k = row_key(row);
            if (!seen.has(k)) seen.set(k, row);
         }
      }
      for (const { groups, eye } of split_tiles(sorted_tiles([...before, w]))) {
         matched = true;
         const targets = groups.map((g, i) => (g.includes(w) ? i : -1)).filter((i) => i >= 0);
         if (eye === w) targets.push(-1);
         for (const idx of targets) {
            const row = tenpai_row(hand.fixed, groups, eye, w, idx);
            const k = row_key(row);
            if (!seen.has(k)) seen.set(k, row);
         }
      }
      if (matched) waits.push(w);
   }
   return { decomps: [...seen.values()], waits: sorted_tiles(waits) };
}

function calculate(hand, book, options = {}, overrides = {}) {
   options = {
      seat: 0,
      round: 0,
      base: true,
      banker: false,
      dealer: 0,
      self: false,
      ready: false,
      ...options,
   };
   const common = get_common(hand, options);
   const manual_flower = Boolean(
      overrides.八仙過海 || overrides.六花不正 || overrides.七搶一 || overrides.一搶七,
   );
   const flower_win = common.八仙過海 || common.六花不正 || manual_flower;
   if (hand.size !== 17 && !(flower_win && hand.size <= 17))
      throw Error(
         `現計 ${hand.size} 張，${hand.size < 17 ? "尚欠 " + (17 - hand.size) : "多出 " + (hand.size - 17)} 張（每槓作三張計，花牌另計）`,
      );
   if (hand.size === 17 && hand.win === undefined) throw Error("請於「/」之後補入食糊牌");
   const tiles = sorted_tiles(hand.loose);
   const before = sorted_tiles(hand.loose.slice(0, -1));
   const ding_names = ["叮", "門叮", "天叮", "地叮", "人叮", "叮即", "食叮", "四家叮"];
   const way_ignore = new Set([
      "底",
      "莊家",
      "自摸",
      "花上自摸",
      "槓上自摸",
      "尾牌連摸",
      "海底撈月",
      "河底撈魚",
      "雙響",
      "三響",
      "十子內",
      "七子內",
      "四子內",
   ]);
   const score_leg = (facts, leg_common = common, leg_overrides = overrides) => {
      const values = Object.assign(Object.create(null), leg_common, facts);
      let result = score_rules(book, values, leg_overrides);
      if (
         !values.門前清 &&
         !options.ready &&
         !result.items.some((i) => ding_names.includes(i.name))
      ) {
         const hand_pts = result.items
            .filter((i) => !i.rule.is_bonus && !way_ignore.has(i.name))
            .reduce((sum, i) => sum + i.points, 0);
         if (hand_pts === 1) {
            const is_self =
               options.self ||
               result.items.some((i) =>
                  ["自摸", "花上自摸", "槓上自摸", "尾牌連摸", "海底撈月"].includes(i.name),
               );
            values[is_self ? "大鴨" : "大雞"] = true;
            result = score_rules(book, values, leg_overrides);
         }
      }
      return result;
   };
   let flower_best, special_best, basic_best;
   if (flower_win) {
      const flower_facts = Object.assign(Object.create(null), {
         底: options.base,
         莊家: options.banker ? options.dealer + 1 : 0,
         叮: options.ready,
         明槓: common.明槓,
         暗槓: common.暗槓,
         兩槓子: common.兩槓子,
         三槓子: common.三槓子,
         四槓子: common.四槓子,
         五槓子: common.五槓子,
         八仙過海: common.八仙過海 || (common.一台花 === 2 && Boolean(overrides.八仙過海)),
         六花不正: !common.八仙過海 && common.六花不正,
      });
      const fl_row = [sorted_tiles(hand.flowers)];
      flower_best = {
         ...score_rules(book, flower_facts, overrides),
         groups: fl_row,
         decomps: [fl_row],
         kind: "花糊",
         waits: [],
      };
   }
   const can_special = hand.size === 17 && hand.fixed.every((g) => g.tiles.length === 4);
   const special_tiles = can_special
      ? sorted_tiles([...tiles, ...hand.fixed.flatMap((g) => g.tiles.slice(0, 3))])
      : [];
   const kind = can_special && get_special(special_tiles, hand.fixed.length > 0);
   if (kind) {
      const all_waits = find_waits(hand, kind);
      const facts = get_special_facts(hand, kind, all_waits, options, special_tiles);
      const special_row = special_tenpai_row(hand.fixed, before, kind);
      special_best = {
         ...score_leg(facts),
         facts,
         first_row: special_row,
         kind,
      };
   }
   if (hand.size === 17) {
      let all_waits, best_pick;
      for (const { groups, eye } of split_tiles(tiles)) {
         all_waits ??= find_waits(hand);
         const hidden = groups.map((tiles) => ({ tiles, open: false }));
         const melds = [...hand.fixed, ...hidden];
         const winners = hidden.filter((g) => g.tiles.includes(hand.win));
         if (eye === hand.win) winners.push(null);
         for (const winner of winners) {
            const facts = get_basic(hand, options, melds, eye, winner, all_waits);
            const result = score_leg(facts);
            if (!basic_best || result.total > basic_best.total) {
               best_pick = tenpai_row(
                  hand.fixed,
                  groups,
                  eye,
                  hand.win,
                  winner ? hidden.indexOf(winner) : -1,
               );
               basic_best = {
                  ...result,
                  facts,
                  first_row: best_pick,
                  kind: "五坎",
               };
            }
         }
      }
   }
   let best;
   if (special_best && basic_best) {
      const common2 = Object.assign(Object.create(null), common, { 底: 0, 莊家: 0 });
      const overrides2 = Object.create(null);
      for (const [k, v] of Object.entries(overrides))
         if (!["底", "莊家"].includes(k) && !book.rules.get(k)?.is_bonus) overrides2[k] = v;
      const second = score_leg(basic_best.facts, common2, overrides2);
      const tag = (list, label) =>
         list.map((item) =>
            ["底", "莊家"].includes(item.name) || item.rule.is_bonus
               ? item
               : { ...item, detail: item.detail ? `${label} · ${item.detail}` : label },
         );
      best = {
         items: [...tag(special_best.items, "嚦咕"), ...tag(second.items, "五坎")].sort(
            compare_items,
         ),
         skipped: [...special_best.skipped, ...second.skipped],
         deductions: [...special_best.deductions, ...second.deductions],
         total: special_best.total + second.total,
         bonus: special_best.bonus,
         first_row: basic_best.first_row,
         kind: "雙食（嚦咕＋五坎）",
      };
   }
   for (const candidate of [special_best, basic_best, flower_best])
      if (candidate && (!best || candidate.total > best.total)) best = candidate;
   if (!best) throw Error("未能拆為五坎一眼或所支援之特殊牌型，請覆核牌碼及槓。");
   if (best !== flower_best) {
      const { decomps, waits } = collect_tenpai(hand, can_special, best.first_row);
      best.decomps = decomps;
      best.groups = decomps[0];
      best.waits = waits;
   }
   delete best.first_row;
   return best;
}

const ODD_SETS = [];
for (let a = 0; a < 9; a++)
   for (let b = a + 3; b < 9; b++)
      for (let c = b + 3; c < 9; c++) ODD_SETS.push([a, b, c]);

/** Generate a valid random 17-tile winning hand code covering standard and special patterns. */
function random_hand(rng = Math.random) {
   const rand = (n) => Math.floor(rng() * n);
   const pick = (xs) => xs[rand(xs.length)];
   const shuffle = (xs) => {
      const a = [...xs];
      for (let i = a.length - 1; i > 0; i--) {
         const j = rand(i + 1);
         [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
   };
   for (let attempt = 0; attempt < 40; attempt++) {
      const counts = Array(42).fill(0);
      const fixed = [];
      const loose = [];
      let melds = 0;
      const take = (ts) => {
         const next = [...counts];
         for (const t of ts) if (++next[t] > (t < 34 ? 4 : 1)) return false;
         for (let i = 0; i < 42; i++) counts[i] = next[i];
         return true;
      };
      const add_meld = (tiles, mode = "concealed") => {
         if (mode === "concealed") {
            loose.push(...tiles);
         } else if (mode === "open") {
            let shown = [...tiles];
            if (is_run(tiles)) {
               const i = rand(3);
               shown = [tiles[i], ...sorted_tiles(tiles.filter((_, j) => j !== i))];
            }
            fixed.push({ shown, open: true });
         } else {
            fixed.push({ shown: [...tiles], open: mode === "open_kong" });
         }
         melds++;
      };
      const try_meld = (tiles, mode = "concealed") => {
         if (!take(tiles)) return false;
         add_meld(tiles, mode);
         return true;
      };
      const fill_melds = (pool, modes, chow_rate = 0.72) => {
         const chows = pool.filter((t) => t < 27 && rank(t) <= 7 && pool.includes(t + 1) && pool.includes(t + 2));
         for (let k = 0; k < 40 && melds < 5; k++) {
            const mode = modes(melds);
            if (mode !== "open_kong" && mode !== "dark_kong" && chows.length && rng() < chow_rate) {
               const t = pick(chows);
               try_meld([t, t + 1, t + 2], mode);
            } else {
               const t = pick(pool);
               const n = mode === "open_kong" || mode === "dark_kong" ? 4 : 3;
               try_meld(Array(n).fill(t), mode);
            }
         }
      };
      const add_pair = (pool) => {
         for (const t of shuffle(pool)) {
            if (take([t, t])) {
               loose.push(t, t);
               return true;
            }
         }
         return false;
      };
      const roll = rng();
      if (roll < 0.007) {
         const pair = pick(ORPHANS);
         take(ORPHANS);
         take([pair]);
         loose.push(...ORPHANS, pair);
         const er = rng();
         if (er < 0.08) {
            const t = pick(range(27).filter((x) => !ORPHANS.includes(x)));
            try_meld([t, t, t, t], rng() < 0.5 ? "dark_kong" : "open_kong");
         } else if (er < 0.35) {
            const t = pick(shuffle(range(34)).filter((x) => counts[x] <= 1));
            try_meld([t, t, t], "concealed");
         } else {
            const s = rand(3);
            const r = rng() < 0.35 ? pick([0, 6]) : rand(7);
            try_meld([s * 9 + r, s * 9 + r + 1, s * 9 + r + 2], "concealed");
         }
      } else if (roll < 0.02) {
         const or = rng();
         let sets;
         if (or < 0.05) {
            const s = pick(ODD_SETS);
            sets = [s, s, s];
         } else if (or < 0.15) {
            sets = shuffle([
               [0, 3, 6],
               [1, 4, 7],
               [2, 5, 8],
            ]);
         } else {
            sets = [pick(ODD_SETS), pick(ODD_SETS), pick(ODD_SETS)];
         }
         const tiles16 = [...sets.flatMap((ts, s) => ts.map((r) => s * 9 + r)), ...range(7).map((k) => 27 + k)];
         const pair = pick(tiles16);
         if (take(tiles16) && take([pair])) loose.push(...tiles16, pair);
      } else if (roll < 0.045) {
         const lr = rng();
         let pool;
         if (lr < 0.03) {
            const s = rand(3);
            pool = range(9).map((r) => s * 9 + r);
         } else if (lr < 0.12) {
            const s = rand(3);
            pool = [...range(9).map((r) => s * 9 + r), ...range(7).map((k) => 27 + k)];
         } else {
            pool = range(34);
         }
         const order = shuffle(pool);
         const t0 = order[0];
         if (take([t0, t0, t0])) {
            loose.push(t0, t0, t0);
            let idx = 1;
            if (rng() < 0.12 && idx < order.length) {
               const t1 = order[idx++];
               if (take([t1, t1, t1, t1])) loose.push(t1, t1, t1, t1);
            }
            while (loose.length < 17 && idx < order.length) {
               const t = order[idx++];
               if (take([t, t])) loose.push(t, t);
            }
         }
      } else if (roll < 0.105) {
         const pool = rng() < 0.08 ? ORPHANS : range(34);
         const n_fixed = rng() < 0.15 ? 0 : pick([1, 2, 2, 3, 3, 4]);
         const mode_at = (i) =>
            i >= n_fixed ? "concealed" : rng() < 0.05 ? "open_kong" : rng() < 0.08 ? "dark_kong" : "open";
         fill_melds(pool, mode_at, 0);
         add_pair(pool);
      } else if (roll < 0.2) {
         const s = rand(3);
         const pure = rng() < 0.2;
         const suit_tiles = range(9).map((r) => s * 9 + r);
         const honors = range(7).map((k) => 27 + k);
         const pool = pure ? suit_tiles : [...suit_tiles, ...honors];
         const n_fixed = rng() < 0.28 ? 0 : pick([1, 1, 2, 2, 3, 4]);
         const mode_at = (i) =>
            i >= n_fixed ? "concealed" : rng() < 0.04 ? "open_kong" : rng() < 0.06 ? "dark_kong" : "open";
         if (!pure) {
            const ht = pick(honors);
            const m0 = mode_at(0);
            try_meld(Array(m0.endsWith("_kong") ? 4 : 3).fill(ht), m0);
            const r = rand(7);
            const m1 = mode_at(1);
            try_meld([s * 9 + r, s * 9 + r + 1, s * 9 + r + 2], m1.endsWith("_kong") ? "open" : m1);
         }
         fill_melds(pool, mode_at, 0.72);
         add_pair(pool);
      } else if (roll < 0.44) {
         const mode_at = () => (rng() < 0.015 ? "dark_kong" : "concealed");
         if (rng() < 0.28) {
            const mr = rng();
            if (mr < 0.5) {
               const r = rand(7);
               const suits =
                  rng() < 0.15
                     ? shuffle([0, 1, 2])
                     : rng() < 0.35
                       ? [rand(3), rand(3)]
                       : shuffle([0, 1, 2]).slice(0, 2);
               for (const s of suits) try_meld([s * 9 + r, s * 9 + r + 1, s * 9 + r + 2], "concealed");
            } else if (mr < 0.8) {
               const d = pick([1, 2]);
               const start = rand(7 - 2 * d);
               const same = rng() < 0.35;
               const suits = same ? Array(3).fill(rand(3)) : shuffle([0, 1, 2]);
               for (let i = 0; i < 3; i++) {
                  const base = suits[i] * 9 + start + i * d;
                  try_meld([base, base + 1, base + 2], "concealed");
               }
            } else if (mr < 0.93) {
               const suits = shuffle([0, 1, 2]);
               for (let i = 0; i < 3; i++)
                  try_meld([suits[i] * 9 + i * 3, suits[i] * 9 + i * 3 + 1, suits[i] * 9 + i * 3 + 2], "concealed");
            } else {
               const s = rand(3);
               for (const r of [0, 3, 6]) try_meld([s * 9 + r, s * 9 + r + 1, s * 9 + r + 2], "concealed");
            }
         }
         fill_melds(range(34), mode_at, 0.82);
         add_pair(range(34));
      } else {
         const n_fixed = pick([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 5]);
         const mode_at = (i) =>
            i >= n_fixed
               ? "concealed"
               : n_fixed === 5
                 ? "open"
                 : rng() < 0.04
                   ? "open_kong"
                   : rng() < 0.06
                     ? "dark_kong"
                     : "open";
         fill_melds(range(34), mode_at, 0.78);
         add_pair(range(34));
      }
      if (loose.length + fixed.length * 3 !== 17 || !loose.length) continue;
      const flowers = range(8)
         .map((i) => 34 + i)
         .filter(() => rng() < 0.16);
      const wi = rand(loose.length);
      const win = loose[wi];
      const standing = sorted_tiles(loose.filter((_, i) => i !== wi));
      const code = [
         pack_codes(flowers),
         ...fixed.map((g) => (g.open ? `[${pack_codes(g.shown)}]` : `{${pack_codes(g.shown)}}`)),
         pack_codes(standing),
         `/ ${TILE_CODES[win]}`,
      ]
         .filter(Boolean)
         .join(" ");
      try {
         const parsed = parse_hand(code);
         const tiles = sorted_tiles(parsed.loose);
         const can_sp = parsed.size === 17 && parsed.fixed.every((g) => g.tiles.length === 4);
         const sp_tiles = can_sp ? sorted_tiles([...tiles, ...parsed.fixed.flatMap((g) => g.tiles.slice(0, 3))]) : [];
         if ((can_sp && get_special(sp_tiles, parsed.fixed.length > 0)) || !split_tiles(tiles).next().done)
            return code;
      } catch {}
   }
   throw Error("無法生成有效隨機手牌");
}
