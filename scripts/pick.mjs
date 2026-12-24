// "Who took part?": a small window with every hero ticked. Used wherever renown goes to the heroes, not the party.
import { t } from "./i18n.mjs";
import { escapeHTML as esc } from "./util.mjs";
import { heroes } from "./state.mjs";

/** The chosen actor ids, or null if the GM cancelled. */
export async function pickHeroes(text) {
  const boxes = heroes().map(h => `<label class="pf-pick"><input type="checkbox" name="hero" value="${esc(h.id)}" checked> ${esc(h.name)}</label>`).join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title: t("Pick.Title") },
    classes: ["planar-factions"],
    content: `<p>${esc(text)}</p>${boxes || `<p>${esc(t("Console.NoHeroes"))}</p>`}`,
    ok: { label: t("Pick.Ok"), callback: (ev, button) => [...button.form.querySelectorAll("[name=hero]:checked")].map(x => x.value) },
    rejectClose: false
  });
}
