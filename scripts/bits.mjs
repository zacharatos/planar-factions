// Small pieces of markup for faction dice and feats, shared by the console, the Standing window and the character sheet.
import { t } from "./i18n.mjs";
import { escapeHTML as esc, FEAT_RENOWN } from "./util.mjs";
import { skillNames } from "./dice.mjs";

const tip = s => `data-tooltip="${esc(s)}"`;

/** One hero's die: its size now, and whether it is worn, empty or withheld. */
export function dieBadge(die) {
  if (!die) return "";
  if (die.blocked) return `<span class="pf-die off" ${tip(t("Dice.BlockedHint"))}><i class="fa-solid fa-ban"></i> ${esc(t("Dice.Blocked"))}</span>`;
  if (die.empty) return `<span class="pf-die off" ${tip(t("Dice.EmptyHint", { full: `d${die.full}` }))}><i class="fa-solid fa-dice-d${die.full}"></i> ${esc(t("Dice.EmptyShort"))}</span>`;
  return `<span class="pf-die ${die.worn ? "worn" : ""}" ${tip(die.worn ? t("Dice.WornHint", { full: `d${die.full}` }) : t("Dice.FullHint"))}><i class="fa-solid fa-dice-d${die.size}"></i> d${die.size}</span>`;
}

/** "Helps with: Religion, Insight" */
export const dieSkills = f => (f.die ? `<p class="pf-dieskills"><i class="fa-solid fa-dice"></i> ${esc(t("Dice.HelpsWith", { skills: skillNames(f.die.skills) }))}</p>` : "");

/** The faction's feat, for a hero who has it or may earn it. */
export function featLine(f, hero) {
  if (!f.feat || !hero?.feat) return "";
  const on = hero.feat.earned;
  return `<div class="pf-feat ${on ? "on" : ""}"><p><i class="fa-solid ${on ? "fa-award" : "fa-lock"}"></i> <strong>${esc(f.feat.name)}</strong>${on ? "" : ` <small>${esc(t("Feat.Locked", { n: FEAT_RENOWN }))}</small>`}</p>
    <p>${esc(f.feat.text)}</p>${f.feat.steady ? `<p class="pf-hint">${esc(t("Feat.Steady", { skill: skillNames([f.feat.steady]) }))}</p>` : ""}</div>`;
}
