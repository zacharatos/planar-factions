// A faction die from the roll window to the Long Rest, against stubbed Foundry globals.
import { test } from "node:test";
import assert from "node:assert/strict";

const hooks = {};
globalThis.Hooks = { once() {}, on: (name, fn) => { (hooks[name] ??= []).push(fn); }, callAll: () => true };
const fire = (name, ...args) => (hooks[name] ?? []).forEach(fn => fn(...args));
const tick = () => new Promise(r => setTimeout(r, 20));

const merge = (a, b) => { for (const [k, v] of Object.entries(b)) if (v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object") merge(a[k], v); else a[k] = structuredClone(v); return a; };
const expand = o => { const out = {}; for (const [k, v] of Object.entries(o)) { const ks = k.split("."), last = ks.pop(); let c = out; for (const x of ks) c = c[x] ??= {}; c[last] = v; } return out; };
class Hero {
  constructor(id, name) { Object.assign(this, { id, name, type: "character", hasPlayerOwner: true, img: "", flags: {} }); }
  getFlag(m, k) { return this.flags[m]?.[k]; }
  async setFlag(m, k, v) { return this.update({ [`flags.${m}.${k}`]: v }); }
  async update(data) { const change = expand(data); merge(this.flags, { ...change.flags && Object.fromEntries(Object.keys(change.flags).filter(k => !this.flags[k]).map(k => [k, {}])) }); merge(this, change); fire("updateActor", this, change); }
}
const ilka = new Hero("a1", "Ilka"), bram = new Hero("a2", "Bram");
const pack = { schema: 1, id: "t", factions: [
  { id: "lamps", name: "The Lamplighters", known: true, die: { skills: ["prc", "tool"], lore: "A lamp burns.", favour: "Trim a wick." }, feat: { name: "Night eyes", text: "You see.", steady: "tool" } },
  { id: "gloom", name: "The Gloom", known: true, attitude: "hostile", die: { skills: ["prc"] } },
  { id: "secret", name: "The Secret", die: { skills: ["prc"] } }
] };
const store = new Map(Object.entries({ state: { schema: 1 }, pack, dice: true, track: "heroes", announce: "gm", session: "S01", language: "en", textLanguage: "en" }));
const chat = [];
globalThis.foundry = { applications: { api: {} }, utils: { randomID: () => `id${Math.random()}`, deepClone: v => structuredClone(v) } };
globalThis.CONFIG = { DND5E: { skills: { prc: { label: "Perception" } } } };
globalThis.ui = { notifications: { info() {}, warn() {} } };
globalThis.fetch = async () => ({ json: async () => ({ schema: 1, id: "default", factions: [], ranks: [], perks: [] }) });
globalThis.ChatMessage = { create: async d => { chat.push(d); return d; }, getSpeaker: ({ actor }) => ({ alias: actor.name }) };
globalThis.game = {
  user: { isGM: true, name: "GM", id: "gm" }, users: Object.assign([{ id: "gm", isGM: true }], { activeGM: { isSelf: true } }),
  actors: Object.assign([ilka, bram], { get: id => [ilka, bram].find(a => a.id === id) }),
  settings: { get: (m, k) => store.get(k), set: async (m, k, v) => { store.set(k, structuredClone(v)); return v; } },
  i18n: { lang: "en", localize: k => k, format: (k, d) => `${k} ${JSON.stringify(d)}` }
};

const { registerDice, choices, diceOf } = await import("../scripts/dice.mjs");
const act = await import("../scripts/actions.mjs");
const { state, loadDefaultPack, view } = await import("../scripts/state.mjs");
await loadDefaultPack();
registerDice();

const form = id => ({ get: k => (k === "planarFactionsDie" ? id : null) });
/** Build a check with a die, roll `result` on it, and fire the hook dnd5e fires after a roll. */
async function check(actor, faction, result, what = { skill: "prc" }, message = {}) {
  const config = { parts: ["@mod"], options: {} };
  fire(what.tool ? "dnd5e.postBuildToolRollConfig" : "dnd5e.postBuildSkillRollConfig", { subject: actor, ...what }, config, 0, { formData: form(faction) });
  const used = config.options.planarFactions;
  const dice = [{ faces: 20, total: 11, options: {} }, ...(used ? [{ faces: used.size, total: result, flavor: used.flavor }] : [])];
  fire(what.tool ? "dnd5e.rollToolCheckV2" : "dnd5e.rollSkillV2", [{ dice, options: config.options, parent: message }], { ...what, subject: actor });
  await tick();
  return config;
}

test("only the hero with the renown has the die, and only from a known, not hostile faction", async () => {
  for (const f of ["lamps", "gloom", "secret"]) await act.renown(f, "a1", 3);
  assert.deepEqual(choices(ilka, { skill: "prc" }).map(c => [c.def.id, c.die.size]), [["lamps", 6]]);
  assert.deepEqual(choices(bram, { skill: "prc" }), [], "the party doesn't share dice");
  assert.deepEqual(choices(ilka, { skill: "ath" }), []);
});

test("the die joins the roll, wears out, asks for a favour, and is used until a Long Rest", async () => {
  const config = await check(ilka, "lamps", 1);
  assert.deepEqual(config.parts, ["@mod", "1d6[The Lamplighters]"]);
  assert.deepEqual([diceOf(ilka).used, diceOf(ilka).wear.lamps], [true, 1]);
  assert.match(chat.at(-1).content, /Dice\.WantsFavour.*Trim a wick/s);
  assert.deepEqual(chat.at(-1).flags["planar-factions"].favour, { faction: "lamps", hero: "a1" });
  assert.equal(state().history.at(-1).kind, "die");
  assert.deepEqual((await check(ilka, "lamps", 6)).parts, ["@mod"], "a second use before a Long Rest adds nothing");
  fire("dnd5e.restCompleted", ilka, { type: "short" }, { type: "short" });
  await tick();
  assert.equal(diceOf(ilka).used, true, "a Short Rest gives nothing back");
  fire("dnd5e.restCompleted", ilka, { type: "long" }, { type: "long" });
  await tick();
  assert.deepEqual([diceOf(ilka).used, diceOf(ilka).wear.lamps], [false, 1], "a Long Rest gives the use back, not the size");
  assert.deepEqual((await check(ilka, "lamps", 4)).parts, ["@mod", "1d4[The Lamplighters]"]);
  assert.equal(diceOf(ilka).wear.lamps, 1);
});

test("a forged choice is refused, and the card follows a private roll", async () => {
  await ilka.setFlag("planar-factions", "dice", { used: false });
  assert.deepEqual((await check(ilka, "gloom", 6)).parts, ["@mod"]);
  await check(ilka, "lamps", 2, { skill: "prc" }, { whisper: ["gm"], blind: true });
  assert.deepEqual([chat.at(-1).whisper, chat.at(-1).blind], [["gm"], true]);
  assert.deepEqual(choices(ilka, { skill: "prc" }), [], "the d4 is empty");
});

test("renown gained or a debt paid fills the die again", async () => {
  await act.renownMany("lamps", ["a1", "a2"], 1);
  assert.equal(diceOf(ilka).wear.lamps, undefined);
  await ilka.update({ "flags.planar-factions.dice.wear.lamps": 1 });
  const e = await act.entryAdd({ kind: "debt", with: { faction: "lamps" }, who: ["a1"], what: "a wick" });
  await act.entryStatus(e.id, "paid");
  assert.equal(diceOf(ilka).wear.lamps, undefined);
});

test("with the feat the die stays whole on its own check", async () => {
  await act.member("lamps", "a1", true);
  await ilka.setFlag("planar-factions", "dice", { used: false });
  await check(ilka, "lamps", 1, { tool: "tinker" });
  assert.equal(diceOf(ilka).wear.lamps, undefined);
  assert.match(chat.at(-1).content, /Dice\.Steady/);
  assert.ok(!chat.at(-1).content.includes("WantsFavour"));
});

test("a party award reaches every hero, and switching the rule off hides dice and feats", async () => {
  const before = view().factions[0].heroes.map(h => h.score);
  await act.renown("lamps", "party", 1);
  assert.deepEqual(view().factions[0].heroes.map(h => h.score), before.map(n => n + 1));
  store.set("dice", false);
  assert.deepEqual([view().factions[0].die, view().factions[0].heroes[0].die, view().factions[0].feat], [null, null, null]);
});
