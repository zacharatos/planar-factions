# Changelog

All notable changes to this module. The format follows [Keep a Changelog](https://keepachangelog.com/); versions follow [SemVer](https://semver.org/).

## [0.3.0]

### Added
- **Faction dice.** A hero's own Renown with a faction gives that hero a die (1: d4, 3: d6, 10: d8, 25: d10, 50: d12; members one size bigger) for checks with the faction's skills. The skill and tool roll window gets a *Faction die* line that offers only what the rule allows: a known, not Hostile faction, a die that isn't empty, one use per Long Rest. On a 2 the die shrinks one size; on a 1 it shrinks and the faction asks a small favour, which the GM can add to the ledger from the chat card. Gaining Renown with the faction, or paying a debt to it, fills the die.
- **Faction feats.** A member with Renown 3+ has the faction's feat: a short benefit in words, and one skill on which the die never wears down.
- **A Factions tab on the character sheet** with that hero's Renown, ranks, dice, feats, perks and open debts. The GM can give Renown from there.
- **"Who took part?"** Renown awards and `@Renown` buttons without a hero's name ask which heroes get it, everyone ticked.
- A button that hands Renown recorded for the whole party over to the heroes.
- Console: wear down or refill a die, give a use back. Settings: *Faction dice*, *Factions on the character sheet*.
- Packs: `die` and `feat` per faction. API: `renownMany`, `refillDie`, `giveBackUse`.

### Changed
- **Renown is tracked for each hero by default** (*Track renown for*). A world that chose another option keeps it. `api.renown(faction, "party", n)` gives it to every hero while only the heroes are tracked.

## [0.2.0]

### Added
- **Each user picks the module's language (EN/ΕΛ).** A button in the GM console and in the players' Standing window switches that window, its title and the pack text (faction names, ranks, perks) between English and Greek for that user only. The choice is also in the module settings (*My language for Planar Factions*); "The world's default" follows the world setting.

### Changed
- *Pack language* is now **Default language**: the module's windows, faction names and the journal page for everyone who hasn't chosen one ("Same as Foundry" by default).
- Shared output stays in the world's language: chat cards and the «Factions & Favours» page don't follow the GM's own EN/ΕΛ choice.
- The manifest recommends Planar Codex (the page becomes a Codex note).
- CI and release workflows use `actions/checkout@v5` and `actions/setup-node@v5`; CI runs with read-only repository permissions.

## [0.1.0]

First release.

- Standing with every faction: attitude toward the party (Hostile / Indifferent / Friendly), renown for the party and for each hero (the 2024 DMG Renown rule: never below 0, recognition at 3+, ranks and perks at thresholds), membership and ranks, next rank, downtime to the next point, level-based renown, DMG award buttons.
- Contacts, with faction, role, attitude, what they offer and when they were met; drop an actor to make one.
- A ledger of debts and favours: with a faction, a contact or a name; the party or named heroes; weight; due; open / called in / paid / broken / forgiven, with a log per entry.
- Everything hidden from the players until revealed; GM-only debts.
- The players' Standing window (read-only), and a button to open it on every player's screen.
- Journal buttons: `@Faction`, `@Renown`, `@Attitude`, `@Debt`, `@Favour`, `@Ledger`.
- History of every change with session and reason; a GM journal page rebuilt after each change (a Planar Codex note when the Codex is active).
- Chat announcements (GM only, everyone for known things, or off).
- JSON packs: factions, ranks, perks, missions, contacts and ledger seeds. A generic pack ships with the module (no factions).
- Macro API. English and Greek.
