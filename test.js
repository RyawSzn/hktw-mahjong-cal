const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = (path) => fs.readFileSync(`${__dirname}/${path}`, "utf8");
for (const file of ["rules", "hand"])
   vm.runInThisContext(read(`web/${file}.js`), { filename: file });
const source = read("web/hk.mj");
const book = parse_rules(source);
const score = (facts, rules = book) => score_rules(rules, facts);
const calc = (text, options = {}, overrides = {}) =>
   calculate(parse_hand(text), book, options, overrides);
const names = (result) => result.items.map((i) => i.name);
const closed = { 門前清: true };
const both = { ...closed, 自摸: true, 叮: true };

test("預設番表嚴格跟從 CUHK 1.0 beta PDF（156 項、無 @、無獎罰及舊版同名項目）", () => {
   assert.equal(book.rules.size, 156);
   assert.ok([...book.rules.values()].every((r) => r.shared.length === 0));
   assert.ok(![...book.rules.keys()].some((k) => k.startsWith("獎罰_")));
   for (const removed of ["八連對", "全姊妹", "四同順", "五同順"])
      assert.ok(!book.rules.has(removed), removed);
   for (const kept of [
      "門摸",
      "門叮",
      "全步高",
      "全相逢",
      "通天清龍",
      "通天雜龍",
      "三連對",
      "雙般高",
      "三缺",
      "推不倒",
      "藍一色",
      "六花不正",
      "一搶七",
      "九子連環",
   ])
      assert.ok(book.rules.has(kept), kept);
});
for (const [title, facts, expected] of [
   ["普通自摸", { 自摸: true }, 1],
   ["門清", closed, 5],
   ["門叮", { ...closed, 叮: true }, 15],
   ["門摸", { ...closed, 自摸: true }, 10],
   ["門叮加門摸", both, 20],
   ["已上牌的叮加摸", { 自摸: true, 叮: true }, 6],
])
   test(title, () => {
      const res = score(facts);
      assert.equal(res.total, expected);
      assert.deepEqual(res.deductions, []);
   });

test("積木式計番零扣減：門清 5 + 門叮 10 + 門摸 5，嚦咕／不搭／十三么配門叮 10 門摸 5 不計門清", () => {
   const result = score({ ...both, 底: true });
   assert.deepEqual(names(result), ["門前清", "門摸", "門叮", "底"]);
   assert.deepEqual(result.deductions, []);
   assert.equal(result.total, 25);
   for (const handText of [
      "1122m4455p7799s11222f",
      "147m258p369s12345677f",
      "19m19s19p1234567f123m7f",
   ]) {
      const r = calc(handText, { self: true, ready: true, base: false });
      assert.equal(r.items.find((i) => i.name === "門叮").points, 10);
      assert.equal(r.items.find((i) => i.name === "門摸").points, 5);
      assert.ok(!names(r).includes("門前清"));
      assert.deepEqual(r.deductions, []);
   }
});
test("純 : 觸發條件不做隱式扣減；舊檔 @ 仍兼容並只扣大於 1 番共用項", () => {
   const pure = parse_rules("B=15:A1&A2\nC=10:A1&A3\nA1=5\nA2=5\nA3=1\nA4=2");
   const rPure = score({ A1: 1, A2: 1, A3: 1, A4: 1 }, pure);
   assert.equal(rPure.total, 38);
   assert.deepEqual(rPure.deductions, []);

   const legacy = parse_rules("A1=5\nA2=5\nA3=1\nB=15:A1&A2 @ A1 ! A2\nC=10:A1&A3 @ A1 ! A3");
   const rLegacy = score({ A1: 1, A2: 1, A3: 1 }, legacy);
   assert.equal(rLegacy.total, 20);
   assert.deepEqual(
      rLegacy.deductions.map((d) => [d.key, d.points]),
      [["A1", 5]],
   );
   const rOne = score(
      { A1: 1, A2: 1, A3: 1 },
      parse_rules("A1=1\nA2=5\nA3=1\nB=15:A1&A2 @ A1 ! A2\nC=10:A1&A3 @ A1 ! A3"),
   );
   assert.equal(rOne.total, 25);
   assert.deepEqual(rOne.deductions, []);
});
test("三項共用、跨檔加番、改基本值", () => {
   const rules = parse_rules(source + "\n夜局 = 1 : ?\n夜門 = 12 : 夜局 & 門前清");
   assert.equal(score_rules(rules, both, { 夜局: 1 }).total, 33);
   assert.equal(
      score({ ...closed, 自摸: true }, parse_rules(source.replace("門前清 = 5", "門前清 = 4")))
         .total,
      9,
   );
});
test("淘汰項目不再扣除其他番種，互斥留高番，天叮可配天糊", () => {
   assert.equal(
      score({ 甲: 1, 乙: 1, 丙: 1 }, parse_rules("甲 = 12 ! 乙\n乙 = 8 ! 丙\n丙 = 2")).total,
      14,
   );
   assert.equal(score({ 甲: 1, 乙: 1 }, parse_rules("甲 = 10 ! 乙\n乙 = 20 ! 甲")).total, 20);
   assert.equal(score_rules(book, both, { 天叮: 1 }).total, 45);
   assert.equal(score_rules(book, both, { 天糊: 1, 天叮: 1 }).total, 160);
});
test("一番組成項及無字花大平無負扣減", () => {
   const flushFlowers = score({ 清一色: 1, 無字: 1, 無花: 1 });
   assert.equal(flushFlowers.total, 85);
   assert.deepEqual(names(flushFlowers), ["無字花", "清一色"]);
   assert.deepEqual(flushFlowers.deductions, []);
   const flushFlat = calc("123456789m 234m 678m 55m");
   assert.ok(names(flushFlat).includes("清一色"));
   assert.ok(names(flushFlat).includes("無字花大平"));
   assert.deepEqual(flushFlat.deductions, []);
   assert.equal(score({ 清一色: 1, 無字: 1 }).total, 80);
   assert.equal(score({ 全相逢: 1, 無字: 1, 無花: 1, 平糊: 1 }).total, 40);
   assert.equal(score({ 全步高: 1, 無字: 1, 無花: 1, 平糊: 1 }).total, 40);
});
test("組合排除前判斷、否定、任一、覆寫", () => {
   const rules = parse_rules("甲 = 2\n乙 = 3\n丙 = 4\n合 = 10 : 甲 & ~乙 | 丙 ! 甲、乙、丙");
   assert.equal(score({ 甲: 1 }, rules).total, 10);
   assert.equal(score({ 甲: 1, 乙: 1 }, rules).total, 5);
   assert.equal(score({ 甲: 1, 乙: 1, 丙: 1 }, rules).total, 10);
   assert.equal(score_rules(rules, { 甲: 1 }, { 合: 0 }).total, 2);
});
test("拒絕錯誤引用、循環、重名及任意程式碼", () => {
   for (const text of [
      "甲=1 : 乙",
      "甲=1 ! 乙",
      "甲=1 @ 乙",
      "甲=1 : 乙\n乙=2 : 甲",
      "甲=1\n甲=2",
      "甲=alert(1)",
      "甲=1\n乙=1 @ 甲、甲",
      "甲=3\n乙=1 @ 甲",
   ])
      assert.throws(() => parse_rules(text), /第 \d+ 行/);
});
test("番子國際序、日麻序、花牌及字型 Unicode", () => {
   assert.deepEqual(parse_hand("5f6h7f").loose, parse_hand("765z").loose);
   assert.deepEqual(parse_hand("🀄️🀅🀆").loose, [31, 32, 33]);
   assert.deepEqual(parse_hand("春夏秋冬梅蘭菊竹").flowers, parse_hand("1234q5678*").flowers);
   assert.deepEqual(parse_hand("🀥🀤").flowers, [40, 41]);
   assert.deepEqual(parse_hand("123t456b789w").loose, parse_hand("123p456s789m").loose);
});
test("超張、非法面子、非糊牌不出分", () => {
   for (const text of [
      "11111s",
      "11q",
      "{111m}",
      "[891m]",
      "[123f]",
      "[123q]",
      "0m",
      "8h",
      "123m456p",
      "123456789m123p123s12f",
      "1m9m1p9p1s9s1f2f3f4f5f6f7f 7f",
   ])
      assert.throws(() => calc(text));
});
test("示範手牌暗清龍，明順破門清", () => {
   const hand = "123456789m 234p 678s 55p";
   const result = calc(hand, { self: true, ready: true });
   assert.equal(result.total, 73);
   assert.equal(result.items.find((i) => i.name === "清龍").points, 20);
   assert.deepEqual(result.waits, [10, 13]);
   assert.deepEqual(result.deductions, []);
   const open = calc("[123m]456789m 234p 678s 55p", { self: true, ready: true });
   assert.equal(open.total, 54);
   assert.equal(open.items.find((i) => i.name === "清龍").points, 15);
   assert.ok(!names(open).includes("門摸"));
});
test("假獨與兩步雜步高／一色連環套", () => {
   const shot = calc("[123m][456m][789m] 234p 678s 55p", { self: true });
   assert.equal(shot.total, 44);
   assert.equal(shot.items.find((i) => i.name === "假獨").points, 1);
   assert.equal(shot.items.find((i) => i.name === "雜連環套").points, 5);
   const twoSided = calc("[123m][456m][789m] 55p 234p 678s", { self: true });
   assert.equal(twoSided.items.find((i) => i.name === "雜連環套").points, 5);
   assert.ok(!names(twoSided).includes("假獨"));
   const single = calc("[123m][456m][789m] 234p 678s 99p", { self: true });
   assert.equal(single.items.find((i) => i.name === "獨獨").points, 2);
   assert.ok(!names(single).includes("假獨"));
   assert.ok(names(calc("[111z][222z][333z] 99p 12345m 3m")).includes("假獨"));
   assert.ok(!names(calc("[111z][222z][333z] 99p 12345m 6m")).includes("假獨"));
   assert.ok(names(calc("[111z][222z][333z] 99p 23345m 4m")).includes("假獨"));
   assert.equal(
      calc("[111z][222z] 123m 345m 567m 55p").items.find((i) => i.name === "清連環套").points,
      20,
   );
   assert.ok(!names(calc("[111z][222z] 123m 456p 789s 55p")).includes("雜三步高"));
});
test("明暗槓、花牌及兩槓子排除單槓", () => {
   const result = calc("{1111m} [9999m] 234p 456p 678s 55p 12345q");
   for (const name of ["兩槓子", "老少碰", "門前清", "一台花", "正花"])
      assert.ok(names(result).includes(name), name);
   assert.ok(!names(result).includes("明槓"));
   assert.ok(!names(result).includes("暗槓"));
   assert.ok(names(calc("{1111m} 234p 456p 678s 789s 55p")).includes("暗槓"));
   assert.ok(names(calc("[9999m] 234p 456p 678s 789s 55p")).includes("明槓"));
});
test("特殊牌型將眼、槓不破門清、多面飛及雙食", () => {
   const orphan = calc("19m19s19p1234567f123m7f");
   assert.equal(orphan.kind, "十三么");
   assert.equal(orphan.total, 156);
   assert.equal(orphan.waits.length, 14);
   assert.ok(orphan.waits.includes(33));
   assert.ok(names(orphan).includes("十三么十三飛"));
   assert.ok(names(orphan).includes("十三混么"));
   assert.throws(() => calc("19m19s19p1234567f 234m 2m"));
   const orphan16 = calc("19m19s19p1234567f 789m 9m");
   assert.equal(orphan16.kind, "十三么");
   assert.equal(orphan16.waits.length, 14);
   assert.ok(orphan16.waits.includes(8));
   assert.equal(orphan16.items.find((i) => i.name === "十三么十三飛").points, 140);
   assert.ok(!names(orphan16).includes("將眼"));
   assert.ok(names(orphan16).includes("十三混么"));
   const orphanNoEye = calc("19m19s19p1234567f 222m 7f");
   assert.equal(orphanNoEye.kind, "十三么");
   assert.ok(!names(orphanNoEye).includes("將眼"));
   const orphanFlower = calc("19m19s19p1234567f 111m 7f");
   assert.equal(orphanFlower.items.find((i) => i.name === "十三花么").points, 30);
   assert.ok(!names(orphanFlower).includes("四歸一"));
   const orphanWind = calc("19m19s19p1234567f 111f 7f", { seat: 0, round: 0 });
   assert.equal(orphanWind.items.find((i) => i.name === "十三花么").points, 30);
   assert.equal(orphanWind.items.find((i) => i.name === "連風牌").points, 3);
   assert.throws(() => calc("19m19s19p123456f 2234m 7f"));
   assert.throws(() => calc("19m19s19p1234567f 5555p"));
   const orphanSingle = calc("19m19s19p123456f 444m 9m 7f");
   assert.equal(orphanSingle.kind, "十三么");
   assert.deepEqual(orphanSingle.waits, [33]);
   assert.equal(orphanSingle.items.find((i) => i.name === "十三么").points, 120);
   assert.ok(names(orphanSingle).includes("獨獨"));
   assert.equal(calc("{5555p} 19m19s19p12345677f").kind, "十三么");
   const openKongOrphan = calc("[5555p] 19m19s19p12345677f");
   assert.equal(openKongOrphan.kind, "十三么");
   assert.ok(!names(openKongOrphan).includes("將眼"));
   assert.throws(() => calc("19m19s19p1234567f 234m 8p"));
   const odd = calc("147m258p369s12345677f");
   assert.equal(odd.waits.length, 16);
   assert.ok(odd.waits.includes(33));
   assert.ok(names(odd).includes("不搭雜龍"));
   const shot = calc("1m4m7m2p5p8p3s6s9s1f2f3f4f5f6f 7f 2p", { base: false });
   assert.equal(shot.total, 93);
   assert.equal(shot.items.find((i) => i.name === "將眼").points, 2);
   const pairs = calc("1122m4455p7799s11222f");
   assert.ok(names(pairs).includes("八飛嚦咕"));
   assert.equal(pairs.items.find((i) => i.name === "將眼").points, 4);
   assert.equal(pairs.items.find((i) => i.name === "將眼").detail, "× 2");
   assert.ok(!names(calc("1133m4466p7799s11f222m")).includes("將眼"));
   const shotPairs = calc("2p 2p 3m 3m 4p 4p 4p 5s 5s 4s 4s 5f 5f 6f 6f 4f / 4f", { ready: true });
   assert.equal(shotPairs.total, 72);
   assert.equal(shotPairs.items.find((i) => i.name === "門叮").points, 10);
   assert.ok(!names(shotPairs).includes("門前清"));
   assert.equal(shotPairs.items.find((i) => i.name === "將眼").points, 4);
   assert.equal(shotPairs.items.find((i) => i.name === "將眼").detail, "× 2");
   const three258 = calc("2p 2p 3m 3m 5s 5s 5s 4p 4p 4s 4s 5f 5f 6f 6f 4f / 4f");
   assert.equal(three258.items.find((i) => i.name === "將眼").points, 2);
   const four258 = calc("2p 2p 2p 2p 3m 3m 4p 4p 4p 4s 4s 5f 5f 6f 6f 4f / 4f");
   assert.equal(four258.items.find((i) => i.name === "將眼").points, 4);
   assert.equal(four258.items.find((i) => i.name === "將眼").detail, "× 2");
   assert.throws(() => calc("[2222m] 1133m4466p7799s11f"));
   assert.throws(() => calc("{2222m} 1133m4466p7799s11f"));
   const dual = calc("112233m 445566p 77s 888s");
   assert.equal(dual.kind, "雙食（嚦咕＋五坎）");
   assert.equal(dual.total, 126);
   assert.ok(dual.waits.includes(25));
   assert.equal(dual.waits.length, 8);
   assert.equal(calc("112233m 445566p 77s 888s", { banker: true, dealer: 1 }).total, 129);
   assert.equal(calc("112233m 445566p 77s 888s", { base: false }).total, 121);
   const dualFlower = calc("112233m 445566p 77s 888s 1q", { base: false });
   assert.equal(dualFlower.items.filter((i) => i.name === "正花").length, 2);
   assert.equal(dualFlower.total, 117);
});
test("八仙過海（未補花花糊／已補花兩台花）、純滿庭芳、綠一色、三／四般高及清四／五步", () => {
   assert.equal(calc("12345678q", { base: false }).total, 40);
   assert.equal(calc("12345678q").total, 45);
   const fullFlowers = calc("123456789m 234p 678s 55p 12345678q");
   assert.ok(!names(fullFlowers).includes("八仙過海"));
   assert.equal(fullFlowers.items.find((i) => i.name === "一台花").points, 20);
   assert.equal(fullFlowers.items.find((i) => i.name === "清龍").points, 20);
   assert.equal(
      calc("123m 234m 123p 222s 234s 22p").items.find((i) => i.name === "純滿庭芳").points,
      80,
   );
   assert.equal(
      calc("234s 234s 666s 888s 666f 22s").items.find((i) => i.name === "綠一色").points,
      140,
   );
   assert.equal(
      calc("234s 234s 234s 234s 888s 66s").items.find((i) => i.name === "綠一色").points,
      160,
   );
   assert.equal(
      calc("[123m] 123m 123m 567p 678s 77p").items.find((i) => i.name === "三般高").points,
      30,
   );
   assert.equal(
      calc("123m 123m 123m 234p 345s 55p").items.find((i) => i.name === "三般高").points,
      60,
   );
   assert.equal(
      calc("[123m] [123m] 123m 123m 567p 77p").items.find((i) => i.name === "四般高").points,
      120,
   );
   assert.equal(
      calc("123m 123m 123m 123m 567p 77p").items.find((i) => i.name === "四般高").points,
      240,
   );
   assert.equal(
      calc("[123m] 234m 345m 456m 555p 77p").items.find((i) => i.name === "清四步高").points,
      40,
   );
   assert.equal(
      calc("123m 234m 345m 456m 555p 77p").items.find((i) => i.name === "清四步高").points,
      80,
   );
   assert.equal(
      calc("[123m] 234m 345m 456m 567m 77p").items.find((i) => i.name === "清五步高").points,
      100,
   );
   assert.equal(
      calc("123m 234m 345m 456m 567m 77p").items.find((i) => i.name === "清五步高").points,
      200,
   );
});
test("全相逢（另計明暗相逢）、全步高（三組五順連步且排除清／雜五步）與雜五步 ABCAB", () => {
   const sisters1 = calc("123m 123p 123s 456m 456p 99s", { base: false });
   assert.equal(sisters1.items.find((i) => i.name === "全相逢").points, 25);
   assert.equal(sisters1.items.find((i) => i.name === "三相逢").points, 15);
   assert.equal(sisters1.items.find((i) => i.name === "相逢").points, 5);
   assert.equal(sisters1.items.find((i) => i.name === "相逢").detail, "暗");
   assert.equal(sisters1.items.find((i) => i.name === "無字花大平").points, 15);
   assert.ok(!names(sisters1).includes("平糊"));
   assert.deepEqual(sisters1.deductions, []);

   const triOnly = calc("123m 123p 123s 456m 789s 99p", { base: false });
   assert.equal(triOnly.items.find((i) => i.name === "三相逢").points, 15);
   assert.ok(!names(triOnly).includes("相逢"));

   const sisters2 = calc("123m 123m 123m 456m 456p 99s", { base: false });
   assert.equal(sisters2.items.find((i) => i.name === "全相逢").points, 25);
   assert.equal(sisters2.items.find((i) => i.name === "三般高").points, 60);
   assert.equal(sisters2.items.find((i) => i.name === "相逢").points, 5);
   assert.equal(sisters2.items.find((i) => i.name === "相逢").detail, "暗");
   assert.equal(sisters2.items.find((i) => i.name === "無字花大平").points, 15);

   const sisters3 = calc("123m 123m 123m 456p 456p 99s", { base: false });
   assert.equal(sisters3.items.find((i) => i.name === "全相逢").points, 25);
   assert.equal(sisters3.items.find((i) => i.name === "三般高").points, 60);
   assert.equal(sisters3.items.find((i) => i.name === "一般高").points, 10);

   const openSisters = calc("[123m] 123p 123s [456m] 456p 99s", { base: false });
   assert.equal(openSisters.items.find((i) => i.name === "全相逢").points, 25);
   assert.equal(openSisters.items.find((i) => i.name === "三相逢").points, 10);
   assert.equal(openSisters.items.find((i) => i.name === "三相逢").detail, "明");
   assert.equal(openSisters.items.find((i) => i.name === "相逢").points, 3);
   assert.equal(openSisters.items.find((i) => i.name === "相逢").detail, "明");

   const ronSisters = calc("123m 123p 123s 45m 456p 99s / 6m", { base: false, self: false });
   assert.equal(ronSisters.items.find((i) => i.name === "全相逢").points, 25);
   assert.equal(ronSisters.items.find((i) => i.name === "三相逢").points, 15);
   assert.equal(ronSisters.items.find((i) => i.name === "三相逢").detail, "暗");
   assert.equal(ronSisters.items.find((i) => i.name === "相逢").points, 3);
   assert.equal(ronSisters.items.find((i) => i.name === "相逢").detail, "明");

   const mixedLightDarkSisters = calc("[123m] 123p 456m 456m 456s 9p / 9p", {
      base: false,
      self: true,
   });
   assert.equal(mixedLightDarkSisters.items.find((i) => i.name === "全相逢").points, 25);
   assert.equal(mixedLightDarkSisters.items.find((i) => i.name === "一般高").points, 10);
   assert.equal(mixedLightDarkSisters.items.find((i) => i.name === "相逢").points, 8);
   assert.equal(mixedLightDarkSisters.items.find((i) => i.name === "相逢").detail, "× 2（1 明、1 暗）");

   const allStep = calc("123m 234m 345m 456p 567s 99p", { base: false });
   assert.equal(allStep.items.find((i) => i.name === "全步高").points, 25);
   assert.equal(allStep.items.find((i) => i.name === "清三步高").points, 30);
   assert.equal(allStep.items.find((i) => i.name === "雜三步高").points, 10);
   assert.equal(allStep.items.find((i) => i.name === "無字花大平").points, 15);
   assert.deepEqual(allStep.deductions, []);

   for (const hand of [
      "123m 234p 345m 456s 567p 99s",
      "234m 345p 456s 567p 678m 99s",
      "345m 456p 567s 678m 789s 99p",
      "123m 234p 345m 456p 567s 99s",
   ]) {
      const res = calc(hand, { base: false });
      assert.equal(res.items.find((i) => i.name === "全步高").points, 25, hand);
      assert.ok(!names(res).includes("雜五步高"), hand);
      assert.ok(!names(res).includes("清五步高"), hand);
   }
   assert.ok(!names(calc("234m 345p 456s 567p 678m 99s")).includes("雜四步高"));
   assert.equal(
      calc("345m 456p 567s 678m 789s 99p").items.find((i) => i.name === "雜四步高").points,
      30,
   );

   assert.ok(!names(calc("123m 234m 345m 234p 345s 99p")).includes("全步高"));
   assert.ok(!names(calc("123m 234m 345m 789p 789s 99p")).includes("全步高"));
   const fiveStep = calc("123m 234m 345m 456m 567m 99p", { base: false });
   assert.equal(fiveStep.items.find((i) => i.name === "清五步高").points, 200);
   assert.ok(!names(fiveStep).includes("全步高"));
   for (const [hand, pts] of [
      ["123m 234p 345s 456m 567p 99s", 80],
      ["234s 345m 456p 567s 678m 99p", 80],
      ["[345p] 456s 567m 678p 789s 99m", 40],
   ]) {
      const res = calc(hand, { base: false });
      assert.equal(res.items.find((i) => i.name === "雜五步高").points, pts, hand);
      assert.ok(!names(res).includes("全步高"), hand);
   }

   const abac = calc("123m 234p 345m 456s 999p 99s", { base: false });
   assert.ok(!names(abac).includes("雜四步高"));
   assert.equal(abac.items.find((i) => i.name === "雜三步高").points, 10);

   assert.equal(
      calc("123m 123m 456p 456p 789s 99m").items.find((i) => i.name === "雙般高").points,
      30,
   );
   assert.equal(
      calc("123m 345m 567m 789m 222p 99s").items.find((i) => i.name === "清金門橋").points,
      80,
   );
   assert.equal(
      calc("123m 345p 567s 789m 222p 99s").items.find((i) => i.name === "雜金門橋").points,
      30,
   );
   assert.equal(
      calc("123m 234p 345s 456m 999p 99s").items.find((i) => i.name === "雜四步高").points,
      30,
   );
});
test("三缺／缺門不計無字但計無字花及無字花大平、3–7 連對、通天清／雜龍", () => {
   const threeMissing = calc("222m 333m 444p 666p 777p 88m", { base: false });
   assert.equal(threeMissing.items.find((i) => i.name === "三缺").points, 30);
   assert.ok(!names(threeMissing).includes("無字"));
   assert.ok(names(threeMissing).includes("無字花"));
   assert.ok(names(calc("123m 678m 234p 789s 234s 99p")).includes("無字花大平"));

   const noFive = calc("123m 678m 234p 789s 234s 99p");
   assert.equal(noFive.items.find((i) => i.name === "缺五").points, 10);
   assert.ok(!names(noFive).includes("無字"));
   assert.ok(!names(noFive).includes("無字花"));
   assert.ok(!names(calc("123m 456m 234p 789s 234s 99p")).includes("缺五"));
   assert.ok(!names(calc("123m 678m 234p 789s 234s 11f")).includes("缺五"));
   const overFive = calc("678m 678p 678s 789m 999p 88s");
   assert.ok(names(overFive).includes("大於五"));
   assert.ok(!names(overFive).includes("缺五"));
   assert.equal(calc("112233m 557799p 11222f").items.find((i) => i.name === "三連對").points, 5);
   assert.equal(calc("112233m 778899m 55p 111f").items.find((i) => i.name === "三連對").points, 10);
   assert.ok(!names(calc("2233344m 6688p 11s 5577f")).includes("三連對"));
   assert.equal(calc("11223344m 112233555f").items.find((i) => i.name === "四連對").points, 10);
   const p5 = calc("1122334455m 1122333f");
   assert.equal(p5.items.find((i) => i.name === "五連對").points, 20);
   assert.ok(!names(p5).includes("四連對"));
   const p6 = calc("112233445566m 11222f");
   assert.equal(p6.items.find((i) => i.name === "六連對").points, 40);
   assert.ok(!names(p6).includes("五連對"));
   const p7 = calc("11223344556677m 111f");
   assert.equal(p7.items.find((i) => i.name === "七連對").points, 80);
   assert.ok(!names(p7).includes("六連對"));
   const p8 = calc("11223334455667788m");
   assert.equal(p8.kind, "嚦咕嚦咕");
   assert.equal(p8.items.find((i) => i.name === "通天清龍").points, 240);
   assert.ok(
      ["三連對", "四連對", "五連對", "六連對", "七連對", "清一色", "無字"].every(
         (k) => !names(p8).includes(k),
      ),
   );
   const ttMixed = calc("11p 22s 33m 44s 55m 666p 77m 88s", { base: false });
   assert.equal(ttMixed.items.find((i) => i.name === "通天雜龍").points, 40);
});
test("暗刻與槓子互斥、小三色連刻複式、混滿庭芳、四歸／八歸、大雞大鴨及額外玩法", () => {
   const k3 = calc("{1111m} {3333m} {5555m} 777m 234p 88s");
   assert.equal(k3.items.find((i) => i.name === "四暗刻").points, 60);
   assert.ok(!names(k3).includes("三槓子"));
   assert.ok(!names(k3).includes("暗槓"));

   const k4 = calc("{1111m} {3333m} {5555m} {7777m} 234p 88s");
   assert.equal(k4.items.find((i) => i.name === "四槓子").points, 120);
   assert.ok(!names(k4).includes("四暗刻"));

   const mc2 = calc("444p 555s 66m 777p 888s 123m");
   assert.equal(mc2.items.find((i) => i.name === "小三色連刻").points, 20);

   const mtf3 = calc("789s 111f 222f 555f 666f 33f");
   assert.equal(mtf3.items.find((i) => i.name === "混滿庭芳").points, 60);

   const eightThree = calc("111m 333m 123m 456p 789s 55p");
   assert.equal(eightThree.items.find((i) => i.name === "八歸三").points, 40);
   assert.ok(!names(eightThree).includes("四歸一"));

   const fourFour = calc("123m 234m 234m 345m 789p 99s");
   assert.equal(fourFour.items.find((i) => i.name === "四歸四").points, 40);
   assert.ok(!names(fourFour).includes("一般高"));
   const fourFourDouble = calc("234m 234m 345m 345m 789p 99s");
   assert.equal(fourFourDouble.items.find((i) => i.name === "四歸四").points, 80);
   assert.equal(fourFourDouble.items.find((i) => i.name === "雙般高").points, 30);

   const chicken = calc("[111m] [234p] 123s 456m 11f 678p 2q");
   assert.equal(chicken.items.find((i) => i.name === "大雞").points, 30);
   const duck = calc("[111m] [234p] 123s 456m 11f 678p 2q", { self: true });
   assert.equal(duck.items.find((i) => i.name === "大鴨").points, 10);
   assert.ok(!names(duck).includes("自摸"));

   assert.equal(
      calc("123p 456s 888p 222s 999s 77f").items.find((i) => i.name === "推不倒").points,
      40,
   );
   assert.equal(
      calc("888p 111f 222f 333f 444f 77f").items.find((i) => i.name === "藍一色").points,
      200,
   );
   assert.equal(score({ 藍一色: 2 }).total, 240);

   const badFlowers = calc("234678q", { self: true });
   assert.equal(badFlowers.kind, "花糊");
   assert.equal(badFlowers.total, 25);
   assert.ok(!names(badFlowers).includes("自摸"));
   const completedBadFlowers = calc("123456789m 234p 678s 55p 234678q");
   assert.ok(!names(completedBadFlowers).includes("六花不正"));
   assert.equal(completedBadFlowers.items.find((i) => i.name === "爛花").points, 6);

   const smallFourWinds = calc("111f 222f 333f 44f 123m 45p / 6p", { seat: 0, round: 0 });
   assert.equal(smallFourWinds.items.find((i) => i.name === "小四喜").points, 80);
   assert.equal(smallFourWinds.items.find((i) => i.name === "連風牌").points, 3);
   assert.equal(smallFourWinds.items.find((i) => i.name === "爛風牌").points, 2);
   assert.equal(smallFourWinds.items.find((i) => i.name === "爛風牌").detail, "× 2");
   assert.ok(!names(smallFourWinds).includes("小三風"));
   assert.ok(!names(smallFourWinds).includes("大三風"));

   const bigFourWinds = calc("111f 222f 333f 444f 123m 5p / 5p", { seat: 0, round: 0 });
   assert.equal(bigFourWinds.items.find((i) => i.name === "大四喜").points, 120);
   for (const w of ["連風牌", "正風牌", "爛風牌"]) assert.ok(!names(bigFourWinds).includes(w), w);
});
test("多解取高番及一龍不重用", () => {
   assert.ok(names(calc("11122233344455566m")).includes("小六連刻"));
   const result = calc("112233456789m 234s 55p");
   assert.equal(result.items.find((i) => i.name === "清龍").points, 20);
});
test("莊數、階梯、暗番、自訂獎罰分帳", () => {
   const result = score_rules(book, { 莊家: 4, 自摸: true, 清龍: [false, true] }, { 尾牌連摸: 3 });
   assert.equal(result.total, 82);
   assert.equal(result.bonus, 0);
   assert.equal(
      score_rules(parse_rules("草 = +0.5底 : ?\n錯 = -2底 : ?"), {}, { 草: 1, 錯: 1 }).bonus,
      -1.5,
   );
   assert.equal(score_rules(book, {}, { 槓上自摸: 1 }).total, 5);
   assert.equal(score_rules(book, {}, { 花上自摸: 1 }).total, 2);
   assert.equal(score_rules(book, {}, { 尾牌連摸: 1 }).total, 10);
   assert.equal(score_rules(book, {}, { 尾牌連摸: 2 }).total, 20);
   assert.equal(book.rules.get("尾牌連摸").max, 7);
   assert.equal(score_rules(book, {}, { 尾牌連摸: 7 }).total, 640);
   assert.throws(() => score_rules(book, {}, { 尾牌連摸: 8 }));
   assert.throws(() => score_rules(parse_rules("級 = 5/20/40"), {}, { 級: 4 }));
   assert.equal(
      calc("123456789m 234p 678s 55p", { self: true, ready: true, base: false }).total,
      68,
   );
   assert.equal(
      calc("123456789m 234p 678s 55p", { self: true, ready: true, banker: false, dealer: 3 }).total,
      73,
   );
   const d0 = calc("123456789m 234p 678s 55p", {
      self: true,
      ready: true,
      banker: true,
      dealer: 0,
   });
   assert.equal(d0.total, 74);
   assert.equal(d0.items.find((i) => i.name === "莊家").detail, "無連莊");
   const d1 = calc("123456789m 234p 678s 55p", {
      self: true,
      ready: true,
      banker: true,
      dealer: 1,
   });
   assert.equal(d1.total, 76);
   assert.equal(d1.items.find((i) => i.name === "莊家").detail, "連 1 莊");
   assert.equal(
      calc("123456789m 234p 678s 55p", { self: true, ready: true, banker: true, dealer: 2 }).total,
      78,
   );
   assert.equal(
      calc("123456789m 234p 678s 55p", {
         self: true,
         ready: true,
         banker: true,
         dealer: 30,
      }).items.find((i) => i.name === "莊家").points,
      61,
   );
   assert.equal(score_rules(parse_rules("莊家 = 2^(n-1)"), { 莊家: 4 }).total, 8);
});
test("拆牌不顯示食糊牌並列出所有聽牌拆法", () => {
   const flat = (row) => [...row.flat()].sort((a, b) => a - b);
   const preWin = (text) => {
      const h = parse_hand(text);
      return [...h.fixed.flatMap((g) => g.tiles), ...h.loose.slice(0, -1)].sort((a, b) => a - b);
   };

   const ex = calc("123456789m 234p 678s 55p");
   assert.deepEqual(ex.decomps, [
      [[0, 1, 2], [3, 4, 5], [6, 7, 8], [10, 11, 12], [23, 24, 25], [13]],
      [[0, 1, 2], [3, 4, 5], [6, 7, 8], [11, 12, 13], [23, 24, 25], [10]],
   ]);

   const twoSided = calc("123m 111p 456p 789s 55p 234s");
   assert.equal(twoSided.decomps.length, 1);
   assert.deepEqual(twoSided.decomps[0].at(-1), [19, 20]);

   const fake = calc("[111z][222z][333z] 99p 12345m 3m");
   assert.equal(fake.decomps.length, 2);
   assert.deepEqual(fake.decomps[0].at(-1), [0, 1]);
   assert.deepEqual(fake.decomps[1].at(-1), [3, 4]);

   for (const [text, count] of [
      ["19m19s19p1234567f123m7f", 1],
      ["1122m4455p7799s11222f", 1],
      ["112233m 445566p 77s 888s", 2],
   ]) {
      const res = calc(text);
      assert.equal(res.decomps.length, count);
      const expected = preWin(text);
      for (const row of res.decomps) assert.deepEqual(flat(row), expected);
   }
});

test("計番明細順序：花字莊槓 → 食糊方法 → 細至大 → 底", () => {
   assert.deepEqual(names(calc("123456789m 234p 678s 55p", { self: true, ready: true })), [
      "假獨",
      "門前清",
      "門摸",
      "門叮",
      "將眼",
      "雜連環套",
      "清龍",
      "無字花大平",
      "底",
   ]);
   assert.deepEqual(
      names(
         calc("{1111m} 222m 333m 111f 55p 234s 1q", {
            self: true,
            ready: true,
            banker: true,
            dealer: 1,
            seat: 0,
            round: 0,
         }),
      ),
      [
         "正花",
         "連風牌",
         "莊家",
         "暗槓",
         "門前清",
         "門摸",
         "門叮",
         "將眼",
         "大三連刻",
         "四暗刻",
         "底",
      ],
   );
   assert.deepEqual(names(calc("19m19s19p1234567f123m7f")), [
      "無花",
      "十三混么",
      "十三么十三飛",
      "底",
   ]);
   assert.deepEqual(names(calc("112233m 445566p 77s 888s", { banker: true, dealer: 0 })), [
      "無字花",
      "無字花",
      "莊家",
      "對碰",
      "門前清",
      "將眼",
      "三連對",
      "雙般高",
      "八飛嚦咕",
      "底",
   ]);

   const groups = [];
   for (const item of calc("123456789m 234p 678s 55p", { self: true, ready: true }).items) {
      const tier = item_tier(item);
      if (!groups.length || groups.at(-1)[0] !== tier) groups.push([tier, []]);
      groups.at(-1)[1].push(item.name);
   }
   assert.deepEqual(groups, [
      ["食糊方法", ["假獨", "門前清", "門摸", "門叮"]],
      ["牌型 · (坎→手牌)", ["將眼", "雜連環套", "清龍", "無字花大平"]],
      ["底", ["底"]],
   ]);

   const fourTiers = [];
   for (const item of calc("{1111m} 222m 333m 111f 55p 234s 1q", {
      self: true,
      ready: true,
      banker: true,
      dealer: 1,
      seat: 0,
      round: 0,
   }).items) {
      const tier = item_tier(item);
      if (fourTiers.at(-1) !== tier) fourTiers.push(tier);
   }
   assert.deepEqual(fourTiers, ["花字莊槓", "食糊方法", "牌型 · (坎→手牌)", "底"]);

   const bonusRes = score_rules(parse_rules("草 = +0.5底 : ?"), {}, { 草: 1 });
   assert.equal(item_tier(bonusRes.items[0]), "另計底");
});

test("三飛與跨牌型拆牌全列、叫糊包含全部可糊張並全用中國數字", () => {
   assert.ok(TILE_NAMES.every((s) => !/\d/.test(s)));
   assert.equal(TILE_NAMES[0], "一萬");
   assert.equal(TILE_NAMES[19], "二索");
   assert.equal(TILE_NAMES[22], "五索");
   assert.equal(TILE_NAMES[25], "八索");
   assert.deepEqual(parse_hand("一二三萬 二索、五索").loose, parse_hand("123m 25s").loose);

   const three = calc("123456789m 34567s 22p 8s");
   assert.deepEqual(three.decomps, [
      [
         [0, 1, 2],
         [3, 4, 5],
         [6, 7, 8],
         [20, 21, 22],
         [10, 10],
         [23, 24],
      ],
      [
         [0, 1, 2],
         [3, 4, 5],
         [6, 7, 8],
         [22, 23, 24],
         [10, 10],
         [20, 21],
      ],
   ]);
   assert.equal(three.waits.map((t) => TILE_NAMES[t]).join("、"), "二索、五索、八索");

   const cross = calc("112233m 445566p 7788s 1m");
   assert.equal(cross.decomps.length, 2);
   assert.equal(
      cross.waits.map((t) => TILE_NAMES[t]).join("、"),
      "一萬、二萬、三萬、四筒、五筒、六筒、七索、八索",
   );
});

test("「/」分隔食糊牌、未滿張不誤標糊牌及錯誤攔截", () => {
   const ex = calc("123456789m 234p 678s 5p / 5p", { self: true, ready: true });
   assert.equal(ex.total, 73);

   const edge = calc("123456789m 678s 2333p / 1p", { self: true, ready: true });
   const fake = calc("123456789m 678s 2333p / 2p", { self: true, ready: true });
   assert.ok(!names(edge).includes("假獨"));
   assert.ok(names(fake).includes("假獨"));

   assert.equal(parse_hand("123456789m 234p 678s 5p ／ 5p").win, 13);

   const withFlowers = parse_hand("[111p] {9999s} 234m 789m 678s 5p / 5p 12q");
   assert.equal(
      calc("[111p] {9999s} 234m 789m 678s 5p / 5p 12q").total,
      calc("[111p] 12q {9999s} 234m 789m 678s 5p / 5p").total,
   );
   assert.equal(withFlowers.win, 13);
   assert.deepEqual(withFlowers.flowers, [34, 35]);
   assert.equal(withFlowers.size, 17);

   const calledChow = parse_hand("[213m] 456789m 234p 678s 5p / 5p");
   assert.deepEqual(calledChow.fixed[0].tiles, [0, 1, 2]);
   assert.deepEqual(calledChow.fixed[0].shown, [1, 0, 2]);
   assert.equal(calc("[213m] 456789m 234p 678s 5p / 5p", { self: true, ready: true }).total, 54);

   const partialSlash = parse_hand("123m / 5p");
   assert.deepEqual(partialSlash.standing, [0, 1, 2]);
   assert.equal(partialSlash.win, 13);
   assert.equal(partialSlash.has_slash, true);

   const partialPlain = parse_hand("123m 5p");
   assert.deepEqual(partialPlain.standing, [0, 1, 2, 13]);
   assert.equal(partialPlain.win, undefined);
   assert.equal(partialPlain.has_slash, false);

   const trailing = parse_hand("123456789m 234p 678s 5p /");
   assert.equal(trailing.win, undefined);
   assert.equal(trailing.size, 16);

   for (const bad of [
      "123456789m 234p 678s / 55p",
      "123m / 456p / 5p",
      "[12/3m] 456789m 234p 678s 55p",
      "123456789m 234p 5p / [678s]",
      "123456789m 234p 678s 55p /",
   ])
      assert.throws(() => calc(bad), bad);
});

test("計番明細右上牌型標示嚦咕嚦咕簡作嚦咕（餘處維持全稱）及頁尾署名", () => {
   const page = read("web/page.html");
   assert.ok(!page.includes('id="example"'));
   assert.ok(page.includes('<button id="random">隨機</button>'));
   assert.ok(!page.includes("123456789m 234p 678s 5p / 5p"));
   assert.ok(page.includes("萬m 筒p 索s 字f 花q · 如 1q [234m] [666p] {5555f} 345678s 2p / 2p"));
   assert.ok(page.includes('<span><span id="book"></span> · <small>© ryawszn</small></span>'));
   assert.ok(page.includes('rel="icon"') && page.includes("data:image/svg+xml,"));

   const nodes = new Map();
   class El {
      constructor(tag) {
         this.tag = tag.toLowerCase();
         this.children = [];
         this.parentElement = { hidden: false };
         this.dataset = {};
         this.attrs = {};
         this.options = [];
         this.selectedIndex = 0;
         this.checked = false;
         this.disabled = false;
         this.hidden = false;
         this.open = false;
         this.value = "";
         this.title = "";
         this.className = "";
         this._text = "";
         this.classList = {
            add: (...c) => {
               this.className = [this.className, ...c].filter(Boolean).join(" ");
            },
         };
      }
      get textContent() {
         return this.children.length
            ? this._text + this.children.map((c) => c.textContent).join("")
            : this._text;
      }
      set textContent(v) {
         this.children = [];
         this._text = String(v ?? "");
      }
      setAttribute(k, v) {
         this.attrs[k] = v;
      }
      append(...items) {
         for (const item of items) {
            if (typeof item === "string") {
               const span = new El("span");
               span._text = item;
               span.parentElement = this;
               this.children.push(span);
            } else {
               item.parentElement = this;
               this.children.push(item);
            }
         }
      }
      replaceChildren(...items) {
         this._text = "";
         this.children = [];
         this.append(...items);
      }
      add(opt) {
         this.options.push(opt);
      }
      checkValidity() {
         return true;
      }
      focus() {}
      querySelectorAll(sel) {
         const out = [];
         const walk = (el) => {
            for (const c of el.children) {
               if (c.tag === sel) out.push(c);
               walk(c);
            }
         };
         walk(this);
         return out;
      }
   }
   const get = (id) => {
      if (!nodes.has(id)) nodes.set(id, new El(id === "seat" || id === "round" ? "select" : "div"));
      return nodes.get(id);
   };
   get("source").value = source;
   class Option {
      constructor(text = "", value = "") {
         this.text = text;
         this.value = value;
      }
   }
   const ctx = vm.createContext({
      document: {
         getElementById: get,
         createElement: (tag) => new El(tag),
      },
      Option,
      Object,
      Array,
      Map,
      Set,
      Number,
      String,
      Math,
      Error,
      URL: { createObjectURL: () => "", revokeObjectURL: () => {} },
      Blob: class {},
      setTimeout,
   });
   for (const file of ["rules", "hand", "app"])
      vm.runInContext(read(`web/${file}.js`), ctx, { filename: file });

   const first = get("code").value;
   assert.ok(first.includes("/"));
   assert.notEqual(get("total").textContent, "—");
   assert.ok(Number(get("total").textContent) > 0);
   assert.equal(get("undo").disabled, true);

   get("random").onclick();
   const second = get("code").value;
   assert.notEqual(second, first);
   assert.ok(second.includes("/"));
   assert.ok(Number(get("total").textContent) > 0);
   assert.equal(get("undo").disabled, false);

   get("undo").onclick();
   assert.equal(get("code").value, first);

   get("clear").onclick();
   assert.equal(get("code").value, "");
   assert.equal(get("total").textContent, "—");

   get("code").value = "2p 2p 3m 3m 4p 4p 4p 5s 5s 4s 4s 5f 5f 6f 6f 4f / 4f";
   get("ready").checked = true;
   get("banker").checked = false;
   ctx.render();

   assert.equal(get("kind").textContent, "嚦咕");
   const rowTitles = get("items")
      .children.filter((el) => el.className.startsWith("row"))
      .map((el) => el.children[0]._text);
   assert.ok(rowTitles.includes("嚦咕嚦咕"));
   assert.ok(rowTitles.includes("五門齊嚦咕"));
   assert.ok(!rowTitles.includes("嚦咕"));

   const skippedDetails = get("skipped").children.map((el) => el.textContent);
   assert.ok(skippedDetails.some((s) => s.includes("嚦咕嚦咕 排除")));

   get("all").checked = true;
   ctx.draw_manual();
   const manualLabels = get("manual").children.map((el) => el.children[0].textContent);
   assert.ok(manualLabels.includes("嚦咕嚦咕 · 40"));
   assert.ok(!manualLabels.includes("嚦咕 · 40"));

   get("code").value = "[5555f] [6666f] [7777f] 123m 234p 5s / 5s";
   ctx.render();
   const rackButtons = get("rack").querySelectorAll("button");
   const redSide = rackButtons[0];
   assert.equal(redSide.className, "tile side");
   assert.equal(redSide.textContent, "5f-");
   const winBtn = rackButtons.find((b) => b.className.includes("win"));
   assert.equal(winBtn.parentElement.className, "chunk standing");
   assert.ok(page.includes("ascent-override: 123.975%;"));
   assert.ok(page.includes("#rack .win::after"));
   assert.ok(page.includes("padding: 0 0.032em 0.375em 0;"));
   assert.ok(!page.includes("inset 0 0 0"));
   assert.ok(get("decomp").textContent.includes("5f-5f5f5f"));
   assert.equal(get("book").textContent, "156 項番種 · 中大麻研番表");
});

test("隨機手牌涵蓋一般糊、副露、槓、花牌及三種特殊牌型且全數可計番", () => {
   let s = 123456789;
   const rng = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
   const seen = new Set();
   const kinds = new Map();
   let openCount = 0;
   let darkKongCount = 0;
   let flowerTotal = 0;
   for (let i = 0; i < 1000; i++) {
      const code = random_hand(rng);
      seen.add(code);
      assert.ok(code.includes("/"), code);
      const parsed = parse_hand(code);
      assert.equal(parsed.size, 17, code);
      const res = calc(code);
      assert.ok(res.total > 0, code);
      kinds.set(res.kind, (kinds.get(res.kind) ?? 0) + 1);
      if (code.includes("[")) openCount++;
      if (code.includes("{")) darkKongCount++;
      flowerTotal += parsed.flowers.length;
   }
   const nFive = kinds.get("五坎") ?? 0;
   const nLikGu = (kinds.get("嚦咕嚦咕") ?? 0) + (kinds.get("雙食（嚦咕＋五坎）") ?? 0);
   const nOdd = kinds.get("十六不搭") ?? 0;
   const nThirteen = kinds.get("十三么") ?? 0;
   const avgFlowers = flowerTotal / 1000;

   assert.ok(seen.size >= 850, `unique=${seen.size}`);
   assert.ok(openCount > 500, `openCount=${openCount}`);
   assert.ok(darkKongCount > 0, "missing dark kongs");
   assert.ok(nFive >= 900, `五坎=${nFive}`);
   assert.ok(nLikGu > 0 && nOdd > 0 && nThirteen > 0, JSON.stringify([...kinds]));
   assert.ok(nLikGu > nThirteen && nThirteen <= 25, `嚦咕=${nLikGu} 十三么=${nThirteen}`);
   assert.ok(avgFlowers >= 0.9 && avgFlowers <= 1.7, `avgFlowers=${avgFlowers}`);
});

test("非自摸食出銃完成之坎或眼一律作明計（四歸、八歸、般高、相逢、步高、清龍、連六、老少上）", () => {
   const shotFour1 = calc("136q [456p] [222f] 33334m 99p 444f / 5m", { banker: true, self: false });
   assert.equal(shotFour1.total, 22);
   const four1Open = shotFour1.items.find((i) => i.name === "四歸一");
   assert.equal(four1Open.points, 5);
   assert.equal(four1Open.detail, "明");

   const selfFour1 = calc("136q [456p] [222f] 33334m 99p 444f / 5m", { banker: true, self: true });
   assert.equal(selfFour1.total, 28);
   const four1Dark = selfFour1.items.find((i) => i.name === "四歸一");
   assert.equal(four1Dark.points, 10);
   assert.equal(four1Dark.detail, "暗");

   const pt = (text, name, self) => calc(text, { self }).items.find((i) => i.name === name).points;
   assert.equal(pt("123m 34m 33m 789p 234s 678s / 5m", "四歸三", false), 10);
   assert.equal(pt("123m 34m 33m 789p 234s 678s / 5m", "四歸三", true), 20);
   assert.equal(pt("123m 345m 789p 234s 678s 3m / 3m", "四歸三", false), 10);
   assert.equal(pt("123m 345m 789p 234s 678s 3m / 3m", "四歸三", true), 20);
   assert.equal(pt("123m 234m 234m 34m 789p 99s / 5m", "四歸四", false), 20);
   assert.equal(pt("123m 234m 234m 34m 789p 99s / 5m", "四歸四", true), 40);
   assert.equal(pt("111m 333m 12m 456p 789s 55p / 3m", "八歸三", false), 20);
   assert.equal(pt("111m 333m 12m 456p 789s 55p / 3m", "八歸三", true), 40);
   assert.equal(pt("123m 12m 456p 789s 111f 55p / 3m", "一般高", false), 5);
   assert.equal(pt("123m 12m 456p 789s 111f 55p / 3m", "一般高", true), 10);
   assert.equal(pt("123m 123m 456p 45p 789s 99m / 6p", "雙般高", false), 20);
   assert.equal(pt("123m 123m 456p 45p 789s 99m / 6p", "雙般高", true), 30);
   assert.equal(pt("123m 123m 12m 456p 789s 55p / 3m", "三般高", false), 30);
   assert.equal(pt("123m 123m 12m 456p 789s 55p / 3m", "三般高", true), 60);
   assert.equal(pt("123m 12p 456s 789s 111f 55p / 3p", "相逢", false), 3);
   assert.equal(pt("123m 12p 456s 789s 111f 55p / 3p", "相逢", true), 5);
   assert.equal(pt("123m 123p 12s 456s 789s 55p / 3s", "三相逢", false), 10);
   assert.equal(pt("123m 123p 12s 456s 789s 55p / 3s", "三相逢", true), 15);
   assert.equal(pt("12345678m 234p 678s 55p / 9m", "清龍", false), 15);
   assert.equal(pt("12345678m 234p 678s 55p / 9m", "雜連環套", false), 10);
   assert.equal(pt("12345678m 234p 678s 55p / 9m", "清龍", true), 20);
   assert.equal(pt("123m 234m 34m 678s 111f 55p / 5m", "清三步高", false), 15);
   assert.equal(pt("123m 234m 34m 678s 111f 55p / 5m", "清三步高", true), 30);
   assert.equal(pt("234m 56m 111p 789s 111f 55p / 7m", "連六", false), 2);
   assert.equal(pt("234m 56m 111p 789s 111f 55p / 7m", "連六", true), 3);
   assert.equal(pt("123m 78m 111p 456s 111f 55p / 9m", "老少上", false), 3);
   assert.equal(pt("123m 78m 111p 456s 111f 55p / 9m", "老少上", true), 5);

   const dup = calc("12233456789m 234s 55p / 1m", { self: false });
   assert.equal(dup.items.find((i) => i.name === "清龍").points, 20);
   assert.equal(dup.items.find((i) => i.name === "清龍").detail, "暗");
   assert.equal(dup.items.find((i) => i.name === "一般高").points, 5);
   assert.equal(dup.items.find((i) => i.name === "一般高").detail, "明");

   const dt = (text, name, self) => calc(text, { self }).items.find((i) => i.name === name).detail;
   assert.equal(dt("123m 12m 456p 789s 111f 55p / 3m", "一般高", false), "明");
   assert.equal(dt("123m 12m 456p 789s 111f 55p / 3m", "一般高", true), "暗");
   assert.equal(dt("123m 12p 456s 789s 111f 55p / 3p", "相逢", false), "明");
   assert.equal(dt("123m 12p 456s 789s 111f 55p / 3p", "相逢", true), "暗");

   assert.equal(score_rules(book, { 相逢: [false, false] }).items[0].detail, "× 2（明）");
   assert.equal(score_rules(book, { 相逢: [true, true] }).items[0].detail, "× 2（暗）");
   assert.equal(score_rules(book, { 清龍: [false, true] }).items[0].detail, "× 2（1 明、1 暗）");
});
