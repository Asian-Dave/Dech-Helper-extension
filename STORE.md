# Publishing

Both stores take the zips from `node build.mjs` (`dist/deck-helper-chrome-<version>.zip`,
`dist/deck-helper-firefox-<version>.zip`). The code is plain, unminified JavaScript with no remote code, so no
build step or source upload is needed for review. Bump `version` in `manifest.base.json` for every upload.

## Before the first upload
1. Put the repository on GitHub (public), so the listing can link source and `PRIVACY.md`.
2. `homepage_url` in `manifest.base.json` points to the GitHub repository.
3. Firefox: the add-on id in `build.mjs` (`gecko.id`) is permanent once published. Change it to your own
   (for example `deck-helper@<your-github-name>`) before the first upload.
4. Screenshots: 1280×800 PNGs of the score card, the Deck Analysis window (each tab) and the manabase window.

## Chrome Web Store (developer account: one-time $5 registration fee)
- **Single purpose:** Analyzes Magic: The Gathering Commander decklists on the Mythic Tools website (and other deck sites) and shows mana, deck health,
  power and theme scores.
- **storage:** caches card data and settings on the device.
- **Host permissions:** api.scryfall.com (card data), json.edhrec.com (commander statistics),
  backend.commanderspellbook.com (combos), archidekt.com and api2.moxfield.com (reading the deck being viewed).
- **Content scripts on mythic.tools, archidekt.com, moxfield.com:** read the open deck and show the analysis button.
- **Remote code:** No.
- **Data usage:** "Website content" (deck card names), sent only to the services above to compute the analysis.
  Not sold, not used for anything else, not used for creditworthiness. Privacy policy URL: link to `PRIVACY.md`.

## addons.mozilla.org (free)
- Upload the Firefox zip as "On this site". Data collection is declared in the manifest (`websiteContent`),
  so Firefox asks users at install.
- License: MIT. Privacy policy: paste `PRIVACY.md`.

## Listing text
**Name:** Deck Helper
**Summary (≤132 chars):** Commander deck analysis for the Mythic Tools website: mana health, deck health, power, themes and manabases.

**Description:**
Deck Helper adds a free deck analysis to Commander decks on the Mythic Tools website (mythic.tools). It also
works on Archidekt and Moxfield, and with any pasted decklist. Open a deck and click "Deck Helper" to get:
- Mana Health: land count, color balance, a 10,000-game commander cast simulation, ramp, tapped lands, fetch targets
- Deck Health: ramp, draw, removal, tutors, protection, recursion, wipes, finishers, strategy, graveyard hate
- Power: our own model from public cEDH play data, Game Changers, combos and deck structure
- Themes and functional categories
- Manabase packages: a land base for your colors at your budget, exportable as TXT or CSV

All numbers are this extension's own estimates from public data (Scryfall, EDHREC, Commander Spellbook).
No account, no tracking, free and open source (MIT).

Icon: "Stack" by Delapouite (game-icons.net), CC BY 3.0.

Not affiliated with or endorsed by Wizards of the Coast, Mythic Tools, Archidekt, Moxfield, Scryfall, EDHREC or
Commander Spellbook. Magic: The Gathering is a trademark of Wizards of the Coast LLC. Portions of the materials used
are property of Wizards of the Coast, used under the Wizards of the Coast Fan Content Policy.
