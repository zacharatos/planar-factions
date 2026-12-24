// Faction dice at the table: the extra line in the skill and tool roll window, what happens after the roll, and the
// Long Rest. A hero's worn dice live in a flag on their own actor, so the player's client writes them itself and no
// GM has to be online. The active GM's client copies each use into the history.
import { MODULE_ID } from "./constants.mjs";
import { t } from "./i18n.mjs";
import { setting } from "./settings.mjs";
import { escapeHTML as esc, dieOf, dieHelps, isSteady, normalizeDice, useDie, recordDie, refillFor, standingOf, heroScore, isMember, localText, TOOL_CHECK } from "./util.mjs";
import { state, defs, heroes, mutate, ctx, local, textLang, inWorldLanguage } from "./state.mjs";

const FIELD = "planarFactionsDie";
const FLAG = "dice";

export const diceOf = actor => normalizeDice(actor?.getFlag?.(MODULE_ID, FLAG));
const isHero = actor => !!actor && heroes().some(h => h.id === actor.id);

/** "Religion, Insight": a die's skills as the system names them. */
export const skillNames = skills => (skills ?? []).map(s => (s === TOOL_CHECK ? t("Dice.AnyTool") : CONFIG.DND5E?.skills?.[s]?.label ?? s)).join(", ");

/* ---------------- before the roll ---------------- */

/** Every die that could help this hero with this check: [{ def, die, steady }]. */
export function choices(actor, check) {
  const st = state(), dice = diceOf(actor), out = [];
  for (const def of defs().factions) {
    if (!dieHelps(def, check)) continue;
    const s = standingOf(st, def);
    if (!s.known) continue;
    const hero = { score: heroScore(s, actor.id), member: isMember(s, actor.id) };
    const die = dieOf(def, { ...hero, attitude: s.attitude, wear: dice.wear[def.id] });
    if (die && !die.empty && !die.blocked) out.push({ def, die, steady: isSteady(def, hero, check) });
  }
  return out;
}

const checkOf = config => ({ skill: config?.skill ?? null, tool: config?.tool ?? null });

/** Put the "Faction die" line in the roll window, under the roll mode. */
function addField(app, element) {
  const actor = app.config?.subject;
  if (!isHero(actor)) return;
  const fieldset = element.querySelector('[data-application-part="configuration"] fieldset');
  if (!fieldset || fieldset.querySelector(`[data-pf-die]`)) return;
  const list = choices(actor, checkOf(app.config));
  if (!list.length) return;
  const group = document.createElement("div");
  group.className = "form-group";
  group.dataset.pfDie = "";
  const label = `<label>${esc(t("Dice.Label"))}</label>`;
  if (diceOf(actor).used) group.innerHTML = `${label}<div class="form-fields"><span class="hint">${esc(t("Dice.UsedHint"))}</span></div>`;
  else group.innerHTML = `${label}<div class="form-fields"><select name="${FIELD}"><option value="">${esc(t("Dice.None"))}</option>${
    list.map(c => `<option value="${esc(c.def.id)}">${esc(local(c.def.name))} (d${c.die.size})</option>`).join("")}</select></div>
    <p class="hint">${esc(t("Dice.Hint"))}</p>`;
  fieldset.append(group);
}

/** The window's choice becomes part of the roll. */
function addDie(process, config, index, { formData } = {}) {
  const id = formData?.get?.(FIELD);
  if (!id || index) return;
  const actor = process.subject;
  if (!isHero(actor) || diceOf(actor).used) return;
  const c = choices(actor, checkOf(process)).find(x => x.def.id === id);
  if (!c) return;
  const flavor = local(c.def.name).replace(/[[\]]/g, "");
  config.parts = [...(config.parts ?? []), `1d${c.die.size}[${flavor}]`];
  config.options = { ...(config.options ?? {}), planarFactions: { faction: id, size: c.die.size, steady: c.steady, flavor } };
}

/* ---------------- after the roll ---------------- */

async function afterRoll(rolls, data) {
  const roll = rolls?.[0], used = roll?.options?.planarFactions, actor = data?.subject;
  if (!used || !isHero(actor)) return;
  const term = roll.dice.findLast(d => d.faces === used.size && (d.flavor ?? d.options?.flavor) === used.flavor);
  const def = defs().factions.find(f => f.id === used.faction);
  if (!term || !def) return;
  const { dice, outcome } = useDie(diceOf(actor), {
    factionId: def.id, size: used.size, result: term.total, steady: used.steady,
    skill: data.skill ?? null, tool: data.tool ?? null, id: foundry.utils.randomID()
  });
  await actor.setFlag(MODULE_ID, FLAG, dice);
  await postUse(actor, def, used, term.total, outcome, roll.parent);
}

/** A small card after the roll. It goes to whoever could see the roll. */
function postUse(actor, def, used, result, o, message) {
  const content = inWorldLanguage(() => {
    const faction = local(def.name), lore = localText(def.die.lore, textLang());
    const lines = [`<p><i class="fa-solid fa-dice-d${used.size}"></i> <strong>${esc(faction)}</strong> · d${used.size}: <strong>${result}</strong></p>`];
    if (lore) lines.push(`<p class="pf-reason">${esc(lore)}</p>`);
    if (used.steady && result <= 2) lines.push(`<p class="pf-rank"><i class="fa-solid fa-award"></i> ${esc(t("Dice.Steady", { feat: localText(def.feat?.name, textLang()) }))}</p>`);
    if (o.shrinks) lines.push(`<p class="pf-worn"><i class="fa-solid fa-arrow-down"></i> ${esc(o.empty ? t("Dice.Empties") : t("Dice.Shrinks", { die: `d${o.next}` }))}</p>`);
    if (o.favour) lines.push(`<p class="pf-worn"><i class="fa-solid fa-scale-balanced"></i> ${esc(t("Dice.WantsFavour"))} ${esc(localText(def.die.favour, textLang()))}</p>`);
    return `<div class="planar-factions-card">${lines.join("")}</div>`;
  });
  return ChatMessage.create({
    content, speaker: ChatMessage.getSpeaker({ actor }),
    whisper: message?.whisper?.map?.(u => u.id ?? u) ?? [], blind: !!message?.blind,
    flags: o.favour ? { [MODULE_ID]: { favour: { faction: def.id, hero: actor.id } } } : {}
  });
}

/** On a card that asks for a favour, the GM gets a button that writes the small debt. */
function addFavourButton(message, html) {
  const f = message.getFlag?.(MODULE_ID, "favour");
  if (!f || !game.user.isGM) return;
  const card = html.querySelector(".planar-factions-card");
  if (!card) return;
  const button = document.createElement("button");
  button.type = "button";
  const source = `die:${message.id}`;
  const done = () => { button.disabled = true; button.textContent = t("Dice.DebtAdded"); };
  if (state().ledger.some(e => e.source === source)) done();
  else {
    button.textContent = t("Dice.AddDebt");
    button.addEventListener("click", async () => {
      button.disabled = true;
      const { entryAdd } = await import("./actions.mjs");
      const def = defs().factions.find(x => x.id === f.faction);
      const what = def?.die?.favour ?? inWorldLanguage(() => t("Dice.SmallFavour"));
      await entryAdd({ kind: "debt", with: { faction: f.faction }, who: [f.hero], what, weight: 1, known: true, source }, { source });
      done();
    });
  }
  card.append(button);
}

/* ---------------- getting dice back (GM) ---------------- */

/** Fill a hero's die with a faction (or all of them with no faction) back to full size. */
export async function refill(actorId, factionId = null) {
  const actor = game.actors.get(actorId), dice = diceOf(actor);
  if (!actor || !(factionId ? dice.wear[factionId] : Object.keys(dice.wear).length)) return false;
  // Flags merge on update, so a refilled die is written as 0, not left out.
  const wear = Object.fromEntries(Object.keys(dice.wear).filter(id => !factionId || id === factionId).map(id => [id, 0]));
  await actor.update({ [`flags.${MODULE_ID}.${FLAG}.wear`]: wear });
  return true;
}

/** Wear a die down one size (or give one size back) by hand. */
export async function wearDie(actorId, factionId, by) {
  const actor = game.actors.get(actorId);
  if (!actor) return;
  await actor.update({ [`flags.${MODULE_ID}.${FLAG}.wear.${factionId}`]: Math.max(0, (diceOf(actor).wear[factionId] ?? 0) + by) });
}

/** Give a hero their use back (a Long Rest, or the GM's word). */
export async function giveBackUse(actor) {
  if (diceOf(actor).used) await actor.setFlag(MODULE_ID, FLAG, { used: false });
}

/** A debt to a faction was paid: its die fills up for the heroes who owed it. */
export async function refillFromDebt(entry) {
  const r = refillFor(entry, state().contacts);
  if (!r) return;
  for (const id of r.who ?? heroes().map(h => h.id)) await refill(id, r.factionId);
}

/** The active GM's client writes each use into the history. */
function record(actor, change) {
  if (!game.users.activeGM?.isSelf || !change?.flags?.[MODULE_ID]?.[FLAG]?.last || !isHero(actor)) return;
  const last = diceOf(actor).last;
  if (last) mutate(s => recordDie(s, actor.id, last, ctx({ heroName: actor.name }))).catch(err => console.warn(`${MODULE_ID} | dice`, err));
}

export function registerDice() {
  const on = fn => (...args) => {
    if (!setting("dice") || setting("track") === "party") return;
    try { Promise.resolve(fn(...args)).catch(err => console.warn(`${MODULE_ID} | dice`, err)); }
    catch (err) { console.warn(`${MODULE_ID} | dice`, err); }
  };
  // Skill and tool checks only. The general ability check hooks also fire for Initiative.
  Hooks.on("renderSkillToolRollConfigurationDialog", on(addField));
  Hooks.on("dnd5e.postBuildSkillRollConfig", on(addDie));
  Hooks.on("dnd5e.postBuildToolRollConfig", on(addDie));
  Hooks.on("dnd5e.rollSkillV2", on(afterRoll));
  Hooks.on("dnd5e.rollToolCheckV2", on(afterRoll));
  Hooks.on("dnd5e.restCompleted", on((actor, result, config) => {
    if ((result?.type ?? config?.type) === "long" && isHero(actor)) return giveBackUse(actor);
  }));
  Hooks.on("renderChatMessageHTML", on(addFavourButton));
  Hooks.on("updateActor", on(record));
}
