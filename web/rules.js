// .mj 只解析數值、名稱與布林運算，不執行檔案內的程式碼。
function parse_rules(text) {
   if (text.length > 200000) throw Error("規則檔過大（上限二十萬字元）");
   const rules = new Map();
   let category = "自訂";
   for (const [index, raw] of text.split(/\r?\n/).entries()) {
      const line = index + 1;
      const [source, note = ""] = raw.split("#", 2).map((s) => s.trim());
      if (!source) continue;
      const header = source.match(/^\[([^\[\]]+)\]$/);
      if (header) {
         category = header[1];
         continue;
      }
      const match = source.match(
         /^([\p{L}\d_]+)\s*=\s*([^\s:!@]+)(?:\s*:\s*([^!@]+))?(?:\s*@\s*([^!]+))?(?:\s*!\s*(.+))?$/u,
      );
      if (!match) throw Error(`第 ${line} 行：格式須為「名稱 = 番數 : 條件 ! 不計項目」`);
      const [, name, value, expr, included, block] = match;
      const shared = included ? included.split(/[,、，]/).map((s) => s.trim()) : [];
      if (rules.has(name)) throw Error(`第 ${line} 行：${name} 重複定義`);
      if (
         !/^(?:\d{1,6}(?:\(\d{1,6}\)|(?:\/\d{1,6})+)?|2n\+1|2\^\(n-1\)|\d{1,4}\*2\^n|[+-]\d{1,5}(?:\.5)?底)$/.test(
            value,
         )
      )
         throw Error(`第 ${line} 行：番數格式有誤「${value}」`);
      const is_manual = expr?.trim() === "?";
      const conditions =
         expr && !is_manual
            ? expr.split("|").map((term) => term.split("&").map((s) => s.trim()))
            : [];
      const excludes = block ? block.split(/[,、，]/).map((s) => s.trim()) : [];
      const levels = value.split("/").map(Number);
      const is_dealer = value === "2n+1" || value === "2^(n-1)";
      const is_tail = /^\d+\*2\^n$/.test(value);
      const is_bonus = value.endsWith("底");
      const nums = value.match(/\d+/g).map(Number);
      const [light, dark] = /\(\d+\)/.test(value) ? nums : [nums[0]];
      const max = is_dealer
         ? 31
         : is_tail
           ? 7
           : levels.length > 1
             ? levels.length
             : is_bonus ||
                 dark !== undefined ||
                 [
                    "將眼",
                    "正花",
                    "爛花",
                    "一台花",
                    "三連對",
                    "四連對",
                    "暗槓",
                    "明槓",
                    "三元牌",
                    "爛風牌",
                    "正風牌",
                    "連風牌",
                    "混滿庭芳",
                    "老少碰",
                    "兩同刻",
                    "兩連刻",
                    "小三色連刻",
                    "大三色連刻",
                 ].includes(name)
               ? 20
               : 1;
      rules.set(name, {
         name,
         line,
         value,
         note,
         category,
         is_manual,
         conditions,
         shared,
         excludes,
         levels,
         light,
         dark,
         is_dealer,
         is_tail,
         is_bonus,
         max,
      });
   }
   if (!rules.size || rules.size > 600) throw Error("請列 1 至 600 項番種規則");
   const sorted = [],
      visiting = new Set();
   function visit(rule) {
      if (visiting.has(rule)) throw Error(`第 ${rule.line} 行：${rule.name} 循環引用`);
      if (sorted.includes(rule)) return;
      visiting.add(rule);
      for (const ref of rule.conditions.flat()) {
         const dep = rules.get(ref.replace(/^~/, ""));
         if (!dep) throw Error(`第 ${rule.line} 行：查無條件「${ref}」`);
         visit(dep);
      }
      for (const ref of rule.excludes) {
         if (ref === rule.name || !rules.has(ref))
            throw Error(`第 ${rule.line} 行：不計項目有誤「${ref}」`);
      }
      let included = 0;
      for (const key of rule.shared) {
         const base = rules.get(key);
         if (
            !base ||
            !/^\d+$/.test(base.value) ||
            base.shared.length ||
            rule.excludes.includes(key) ||
            key === rule.name ||
            rule.is_bonus ||
            rule.is_dealer ||
            rule.levels.length > 1
         )
            throw Error(`第 ${rule.line} 行：共用項「${key}」須為另一固定番種，且不得同時列為不計`);
         included += base.light;
      }
      if (
         new Set(rule.shared).size !== rule.shared.length ||
         included > Math.min(rule.light, rule.dark ?? rule.light)
      )
         throw Error(`第 ${rule.line} 行：共用項重複或超出總番`);
      visiting.delete(rule);
      sorted.push(rule);
   }
   rules.forEach(visit);
   return { rules, sorted };
}

const TIER_1_FLOWERS = [
   "無花",
   "無字",
   "無字花",
   "爛花",
   "正花",
   "一台花",
   "六花不正",
   "七搶一",
   "一搶七",
   "八仙過海",
];
const TIER_1_HONORS = ["爛風牌", "正風牌", "連風牌", "三元牌"];
const TIER_1_KONGS = ["明槓", "暗槓"];
const TIER_2_WAYS = [
   "門前清",
   "叮",
   "門叮",
   "人叮",
   "地叮",
   "天叮",
   "叮即",
   "食叮",
   "四家叮",
   "自摸",
   "門摸",
   "花上自摸",
   "槓上自摸",
   "尾牌連摸",
   "搶槓",
   "海底撈月",
   "河底撈魚",
   "雙響",
   "三響",
   "十子內",
   "七子內",
   "四子內",
   "半求人",
   "全求人",
   "人糊",
   "地糊",
   "天糊",
   "假獨",
   "獨獨",
   "對碰",
   "四絕",
   "八絕",
];
const LOCAL_1 = ["將眼", "十三混么", "十三花么"];
const LOCAL_2 = [
   "四歸一",
   "四歸三",
   "老少上",
   "連六",
   "一般高",
   "相逢",
   "老少碰",
   "兩暗刻",
   "兩槓子",
   "兩同刻",
   "小三色同刻",
   "兩連刻",
   "小三連刻",
   "小三色連刻",
   "小三元",
   "小三風",
   "三元嚦咕",
   "不搭三相逢",
   "三連對",
   "四連對",
];
const LOCAL_3 = [
   "大三元",
   "大三風",
   "小四喜",
   "八歸三",
   "三般高",
   "三相逢",
   "清龍",
   "雜龍",
   "清三步高",
   "雜三步高",
   "清連環套",
   "雜連環套",
   "三暗刻",
   "三槓子",
   "大三色同刻",
   "大三連刻",
   "小四連刻",
   "大三色連刻",
   "四喜嚦咕",
   "五連對",
   "六連對",
   "不搭雜龍",
];
const LOCAL_4 = [
   "大四喜",
   "四歸四",
   "雙般高",
   "四般高",
   "清四步高",
   "雜四步高",
   "清金門橋",
   "雜金門橋",
   "四暗刻",
   "四槓子",
   "大四連刻",
   "小五連刻",
   "七連對",
];

const ITEM_RANK = new Map([
   ...TIER_1_FLOWERS.map((name) => [name, [1, 10]]),
   ...TIER_1_HONORS.map((name) => [name, [1, 20]]),
   ["莊家", [1, 30]],
   ...TIER_1_KONGS.map((name) => [name, [1, 40]]),
   ...TIER_2_WAYS.map((name) => [name, [2, 0]]),
   ...LOCAL_1.map((name) => [name, [3, 10]]),
   ...LOCAL_2.map((name) => [name, [3, 20]]),
   ...LOCAL_3.map((name) => [name, [3, 30]]),
   ...LOCAL_4.map((name) => [name, [3, 40]]),
   ["底", [4, 0]],
]);

/** Classify a scored item into [tier, sub_order]: 花字莊槓 -> 食糊方法 -> 坎至牌 -> 底 -> 自訂底. */
function item_rank({ name, rule }) {
   if (rule?.is_bonus) return [5, 0];
   const fixed = ITEM_RANK.get(name);
   if (fixed) return fixed;
   if (rule?.is_dealer) return [1, 30];
   if (rule?.category && rule.category.includes("花") && rule.category !== "花與字") return [1, 10];
   if (rule?.category && /(?:食糊|叮|狀態|偶然)/.test(rule.category)) return [2, 0];
   return [3, 50];
}

const TIER_LABELS = {
   1: "花字莊槓",
   2: "食糊方法",
   3: "牌型 · (坎→手牌)",
   4: "底",
   5: "另計底",
};

/** Return the display category label for a scored item. */
function item_tier(item) {
   return TIER_LABELS[item_rank(item)[0]];
}

/** Comparator sorting 計番明細 items cleanly without disturbing deduction calculations. */
function compare_items(a, b) {
   const [at, as] = item_rank(a);
   const [bt, bs] = item_rank(b);
   return at - bt || as - bs || a.points - b.points || (a.rule?.line ?? 0) - (b.rule?.line ?? 0);
}

function score_rules(book, facts, overrides = {}) {
   const hits = new Map(),
      matched = new Map();
   for (const rule of book.sorted) {
      const {
         name,
         conditions,
         is_manual,
         value,
         levels,
         is_bonus,
         is_dealer,
         is_tail,
         dark,
         light,
      } = rule;
      let amount = !is_manual && Object.hasOwn(facts, name) ? facts[name] : 0;
      if (conditions.length) {
         const branch = conditions.find((group) =>
            group.every((key) => (key.startsWith("~") ? !hits.has(key.slice(1)) : hits.has(key))),
         );
         if (branch) matched.set(name, branch);
         amount = Boolean(branch);
      }
      if (Object.hasOwn(overrides, name)) amount = overrides[name];
      if (!amount) continue;
      const n_dark = Array.isArray(amount) ? amount.filter(Boolean).length : 0;
      const n = Array.isArray(amount) ? amount.length : Number(amount);
      if (!n) continue;
      if (
         !Number.isInteger(n) ||
         n < 1 ||
         n > (is_dealer ? 31 : is_tail ? 7 : 30) ||
         (levels.length > 1 && n > levels.length)
      )
         throw Error(`${name}：次數逾越範圍`);
      let points,
         detail = "";
      if (is_dealer) {
         points = value === "2n+1" ? 2 * (n - 1) + 1 : 2 ** (n - 1);
         detail = n === 1 ? "無連莊" : `連 ${n - 1} 莊`;
      } else if (is_tail) {
         points = light * 2 ** n;
         detail = `連 ${n} 摸`;
      } else if (levels.length > 1) {
         points = levels[n - 1];
         detail = `第 ${n} 級`;
      } else if (is_bonus) {
         points = parseFloat(value) * n;
         detail = n > 1 ? `× ${n}` : "";
      } else {
         const n_light = n - n_dark;
         points = n_light * light + n_dark * (dark ?? light);
         if (n > 1) detail = `× ${n}`;
         if (dark !== undefined) {
            if (n === 1) detail = n_dark ? "暗" : "明";
            else if (!n_dark) detail += "（明）";
            else if (!n_light) detail += "（暗）";
            else detail += `（${n_light} 明、${n_dark} 暗）`;
         }
      }
      hits.set(name, { name, points, detail, rule });
   }
   const parts_of = (name) => {
      const rule = book.rules.get(name);
      return !rule || rule.is_bonus ? [] : [...new Set(rule.shared)];
   };
   const closure = new Map();
   const all_parts = (name) => {
      if (!closure.has(name)) {
         const set = new Set();
         closure.set(name, set);
         for (const key of parts_of(name)) {
            set.add(key);
            for (const sub of all_parts(key)) set.add(sub);
         }
      }
      return closure.get(name);
   };
   // 先處理沒有被其他候選排除的項目。循環互斥時取高番，同分取檔案先列者。
   const pending = [...hits.values()].sort(
      (a, b) => b.points - a.points || a.rule.line - b.rule.line,
   );
   const items = [],
      skipped = [],
      deductions = [],
      owners = new Map();
   let total = 0,
      bonus = 0;
   const blocks_of = (h) => [...new Set([...all_parts(h.name), ...h.rule.excludes])];
   while (pending.length) {
      const blocked = new Set(pending.flatMap(blocks_of));
      const hit = pending.find((h) => !blocked.has(h.name)) ?? pending[0];
      pending.splice(pending.indexOf(hit), 1);
      items.push(hit);
      const { name, rule, points } = hit;
      if (rule.is_bonus) bonus += points;
      else total += points;
      const included = all_parts(name);
      for (const ref of blocks_of(hit)) {
         const index = pending.findIndex((h) => h.name === ref);
         if (index >= 0)
            skipped.push({ ...pending.splice(index, 1)[0], by: name, included: included.has(ref) });
      }
   }
   // 只在最終保留的番種之間分配共用部分，避免已淘汰的組合仍然扣分；舊檔明列自身組成項不重扣。
   const excluded = new Map();
   for (const { rule, name } of items)
      for (const key of rule.excludes)
         if (!all_parts(name).has(key) && !excluded.has(key)) excluded.set(key, name);
   const points_of = (key) => {
      const base = book.rules.get(key);
      return !base || base.is_bonus ? 0 : (hits.get(key)?.points ?? base.light);
   };
   for (const { name } of items) {
      const seen = new Set();
      const walk = (parent) => {
         for (const key of parts_of(parent)) {
            if (seen.has(key)) continue;
            seen.add(key);
            const points = points_of(key);
            const owner = points > 1 ? (excluded.get(key) ?? owners.get(key)) : null;
            if (owner) {
               total -= points;
               deductions.push({ key, owner, name, points, blocked: excluded.has(key) });
            } else {
               if (points > 1) owners.set(key, name);
               walk(key);
            }
         }
      };
      walk(name);
   }
   items.sort(compare_items);
   return { items, skipped, deductions, total, bonus };
}
