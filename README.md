<p align="center"><img src="src/icons/icon-128.png" width="96" alt="Deck Helper icon"></p>

<h1 align="center">Deck Helper</h1>

<p align="center">Free, open-source Commander deck analysis for the <a href="https://mythic.tools">Mythic Tools</a> website, as a Chrome and Firefox extension.</p>

---

Open a Commander deck on Mythic Tools and click **Deck Helper**. You get a full analysis of the deck, computed
by the extension itself from public data: no account, no subscription, no tracking.

It also works on Archidekt and Moxfield deck pages, and with any decklist pasted into the toolbar popup.

## Features

- **Overall**: one score from power, mana and deck health, plus opening-hand odds, land drops per turn,
  the deck's themes (Spellslinger, Tokens, Midrange, Big Mana…) and functional categories.
- **Mana Health**: land count, color balance, a 10,000-game simulation of casting your commander on curve,
  ramp, tapped lands, colorless lands and fetch targets, each with its own chart and tips.
- **Manabase packages**: a land base for your colors at a budget from Eco to Unlimited, with predicted
  Mana Health, price, added/removed/kept lands, locks, and TXT or CSV export.
- **Deck Health**: ramp, card draw, removal, tutors, protection, recursion, board wipes, finishers,
  strategy and graveyard hate, each against a recommended range, with a "find cards" search in your colors.
- **Power**: a power level from Deck DNA (similarity to homebrew, precon, optimized and cEDH profiles),
  intrinsic card quality, cEDH signature, combos and power metrics, plus suggestions to improve the deck.

All numbers are Deck Helper's own estimates. They are not Mythic Tools' Smart Deck scores and do not use
any Mythic+ data.

## Install

**From the stores:** Chrome Web Store and Firefox Add-ons listings are coming soon.

**From source:**

```sh
git clone https://github.com/Asian-Dave/Dech-Helper-extension.git
cd Dech-Helper-extension
node build.mjs          # needs Node.js 18+; writes dist/chrome and dist/firefox
```

- **Chrome / Edge / Brave:** open `chrome://extensions`, turn on Developer mode, click *Load unpacked* and pick `dist/chrome`.
- **Firefox:** open `about:debugging`, *This Firefox*, *Load Temporary Add-on* and pick `dist/firefox/manifest.json`.

## How it works

Deck Helper reads the card list of the deck you are viewing and looks the cards up in public sources:

| Source | Used for |
|---|---|
| [Scryfall](https://scryfall.com) | card data, prices, images, card roles (ramp, removal, draw…) from Scryfall's tagger |
| [EDHREC](https://edhrec.com) | how often cards appear in cEDH decks, the commander's brackets and popular themes |
| [Commander Spellbook](https://commanderspellbook.com) | combos in the deck and combos one card away |

Results are cached in your browser for a week, so after the first deck most analyses take about a second.
The formulas behind every score are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Privacy

No servers, no accounts, no analytics. Only card names (and the commander's name) are sent to the public
services above. Everything else stays in your browser. See [PRIVACY.md](PRIVACY.md).

## Development

```sh
node build.mjs                 # build both browsers, plus a zip each for the stores
node test/run.mjs [deck.txt]   # analyse a decklist against live data and print every score
python3 -m http.server 8766    # then open http://127.0.0.1:8766/test/ui.html for the window
```

Plain JavaScript, no dependencies and no bundler. The code lives in `src/`: `core/` holds the data access and
analysis, `ui/` the score card and analysis window, and `content/` the page integration. See
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for details and [STORE.md](STORE.md) for publishing.

Issues and pull requests are welcome.

## Credits

Icon: "Stack" by Delapouite ([game-icons.net](https://game-icons.net/1x1/delapouite/stack.html)), CC BY 3.0,
recolored. Card data and images: Scryfall. See [CREDITS.md](CREDITS.md).

## License

[MIT](LICENSE).

Deck Helper is not affiliated with or endorsed by Mythic Tools, Wizards of the Coast, Archidekt, Moxfield,
Scryfall, EDHREC or Commander Spellbook. Magic: The Gathering is a trademark of Wizards of the Coast LLC.
Portions of the materials used are property of Wizards of the Coast, used under the Wizards of the Coast Fan
Content Policy.
