// The Factions tab on the dnd5e character sheet: this hero's own renown, ranks, dice, feats and debts.
// The sheet lists its tabs and parts in two static fields, so the module adds one of each.
import { MODULE_ID, PALETTE, ATTITUDE_ICON } from "./constants.mjs";
import { t } from "./i18n.mjs";
import { setting } from "./settings.mjs";
import { escapeHTML as esc, isOpenEntry } from "./util.mjs";
import { view, defs } from "./state.mjs";
import { diceOf } from "./dice.mjs";
import { dieBadge, dieSkills, featLine } from "./bits.mjs";

const TAB = "planarFactions";
const shown = actor => actor?.type === "character" && setting("sheetTab") && setting("track") !== "party";
let Sheet = null;

export function registerSheet() {
  Sheet = globalThis.dnd5e?.applications?.actor?.CharacterActorSheet ?? null;
  if (!Array.isArray(Sheet?.TABS) || !Sheet.PARTS || Sheet.PARTS[TAB]) return;
  const part = { container: { classes: ["tab-body"], id: "tabs" }, template: `modules/${MODULE_ID}/templates/sheet-tab.hbs`, scrollable: [""] };
  // Before the special traits tab, where the system keeps its own optional tabs.
  const at = (list, match) => { const i = list.findIndex(match); return i < 0 ? list.length : i; };
  const parts = Object.entries(Sheet.PARTS);
  parts.splice(at(parts, ([k]) => k === "specialTraits"), 0, [TAB, part]);
  Sheet.PARTS = Object.fromEntries(parts);
  const tabs = [...Sheet.TABS];
  tabs.splice(at(tabs, x => x.tab === "specialTraits"), 0, { tab: TAB, label: "PLANAR_FACTIONS.Sheet.Tab", icon: "fa-solid fa-landmark-flag", condition: shown });
  Sheet.TABS = tabs;

  Hooks.on("dnd5e.prepareSheetContext", (sheet, partId, context) => {
    if (partId !== TAB) return;
    try { context.planarFactions = sheetHTML(sheet.actor); }
    catch (err) { console.warn(`${MODULE_ID} | sheet`, err); context.planarFactions = ""; }
  });
  Hooks.on("renderCharacterActorSheet", bind);
}

/** Redraw the tab on every open character sheet (after a renown change). */
export function refreshSheets() {
  if (!Sheet) return;
  for (const app of foundry.applications.instances.values()) {
    if (app instanceof Sheet && app.rendered && shown(app.actor)) app.render({ parts: [TAB] });
  }
}

/** What the tab shows for one hero. The GM also sees factions the players don't know yet, marked. */
export function sheetHTML(actor) {
  const gm = game.user.isGM;
  const v = view({ gm });
  const all = defs().factions;
  const mine = v.factions.map(f => ({ f, h: f.heroes.find(x => x.id === actor.id) }))
    .filter(({ h }) => h && (h.score || h.member)).sort((a, b) => b.h.score - a.h.score);
  const used = diceOf(actor).used;
  const top = mine.some(({ h }) => h.die) ? `<p class="pf-use ${used ? "off" : "on"}"><i class="fa-solid ${used ? "fa-hourglass-half" : "fa-dice"}"></i> ${esc(t(used ? "Dice.UsedHint" : "Dice.Ready"))}</p>` : "";
  const cards = mine.map(({ f, h }) => {
    const color = f.color || PALETTE[Math.max(0, all.findIndex(x => x.id === f.id)) % PALETTE.length];
    const award = gm ? `<span class="pf-give">${[-1, 1, 2].map(n => `<button type="button" class="always-interactive" data-pf-give="${n}" data-faction="${esc(f.id)}" data-tooltip="${esc(t(n < 0 ? "Award.offense" : n > 1 ? "Award.mission" : "Award.interests"))}">${n > 0 ? "+" : "−"}${Math.abs(n)}</button>`).join("")}</span>` : "";
    return `<article class="pf-card pf-faction" style="--pf-color:${esc(color)}"><header>
        <div class="pf-who"><strong>${esc(f.name)}</strong>${f.epithet ? ` <small>${esc(f.epithet)}</small>` : ""}${gm && !f.known ? ` <i class="fa-solid fa-eye-slash" data-tooltip="${esc(t("Sheet.Hidden"))}"></i>` : ""}</div>
        ${dieBadge(h.die)}
        <span class="pf-att a-${f.attitude}" data-tooltip="${esc(t(`Attitude.${f.attitude}`))}"><i class="fa-solid ${ATTITUDE_ICON[f.attitude]}"></i></span></header>
      <p class="pf-line"><span>${esc(t("Console.Renown"))} <span class="pf-score">${h.score}</span></span>
        ${h.member ? `<span class="pf-tag">${esc(h.rank || t("Common.Member"))}</span>` : ""}
        ${h.next ? `<small>${esc(t("Console.NextRank", { name: h.next.name, n: h.next.min }))}</small>` : ""}${award}</p>
      ${h.die ? dieSkills(f) : ""}${featLine(f, h)}
      ${h.perks.length ? `<ul class="pf-perks">${h.perks.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}</article>`;
  }).join("");
  const debts = v.ledger.filter(e => isOpenEntry(e) && e.who?.includes(actor.id))
    .map(e => `<li><i class="fa-solid fa-scale-balanced"></i> <strong>${esc(t(`Kind.${e.kind}`))}</strong> · ${esc(e.withName)}: ${esc(e.what)}${gm && !e.known ? ` <i class="fa-solid fa-eye-slash" data-tooltip="${esc(t("Sheet.Hidden"))}"></i>` : ""}</li>`).join("");
  return `${top}${cards || `<p class="pf-empty">${esc(t("Sheet.Empty"))}</p>`}
    ${debts ? `<h3 class="pf-sub">${esc(t("Standing.Tab.ledger"))}</h3><ul class="pf-list">${debts}</ul>` : ""}
    <p class="pf-foot"><button type="button" class="always-interactive" data-pf-open><i class="fa-solid fa-landmark-flag"></i> ${esc(t("Sheet.Open"))}</button></p>`;
}

/** The tab's buttons. The part is a new element after each redraw. */
function bind(sheet, element) {
  const tab = element.querySelector(".pf-sheet");
  if (!tab || tab.dataset.bound) return;
  tab.dataset.bound = "1";
  tab.addEventListener("click", async ev => {
    const give = ev.target.closest("[data-pf-give]");
    try {
      if (give && game.user.isGM) {
        const { renown } = await import("./actions.mjs");
        await renown(give.dataset.faction, sheet.actor.id, Number(give.dataset.pfGive));
      } else if (ev.target.closest("[data-pf-open]")) {
        const { StandingWindow } = await import("./standing.mjs");
        StandingWindow.open();
      }
    } catch (err) { console.warn(`${MODULE_ID} |`, err); ui.notifications.warn(err.message); }
  });
}
