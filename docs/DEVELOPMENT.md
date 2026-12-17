# Deck Helper: development notes

How the extension works, how to build and test it, and how every score is calculated.

## Where it works
- **mythic.tools** deck pages: reads the card list from the page.
- **archidekt.com/decks/…**: reads Archidekt's public deck API.
- **moxfield.com/decks/…**: calls Moxfield's deck API (not tested yet; if it fails, paste the list instead).
- **Any deck:** paste a list in the toolbar popup, with the commander under a `Commander` line or marked `*CMDR*`.

On a deck page, click **Deck Helper** at the bottom right.

**Deck Analysis window:** the Deck Helper button (and each gauge on the score card) opens a window
over the page with four tabs: **Overall** (deck health chips, opening hand chart, land drops, role
counts), **Mana Health** (7 checks, radar chart, details per check), **Deck Health** (9 role checks
against recommended ranges, the cards behind each, and a "Find cards on Scryfall" search in your
colors) and **Power** (power metrics and tips). Overall is the average of Mana Health and Deck Health
until the power level exists. Esc or a click outside closes it.

**Automatic score card on Mythic Tools:** on a Mythic deck that is not a Mythic+ Smart Deck, the
extension reads the deck as soon as the page loads, analyses it, and shows a small card with our Mana
Health, power metrics and commander-on-curve chance where Mythic's locked "?" gauges are (those are
hidden, not removed). It recalculates when you add or remove cards, and a click opens the full panel.
Real Smart Decks keep Mythic's own scores untouched. Turn it off with the checkbox in the popup. If a deck has no commander section (as on
Mythic Tools), the extension guesses one, and you can change it; your choice is remembered per deck.

## Build and install
```
node build.mjs        # writes dist/chrome, dist/firefox and a zip for each
```
- **Chrome:** chrome://extensions → Developer mode → Load unpacked → `dist/chrome`
- **Firefox:** about:debugging → This Firefox → Load Temporary Add-on → `dist/firefox/manifest.json`
  (temporary add-ons are removed on restart; a permanent install needs the zip signed through
  addons.mozilla.org, which can be done as an unlisted add-on). If the button does not appear, open
  about:addons → Deck Helper → Permissions and allow the sites: Firefox asks for host access separately.

## Test
```
node test/run.mjs                      # Clown fixture against live Scryfall, prints every score
node test/run.mjs mydeck.txt
node test/index.mjs                    # builds the role index and times an indexed analysis
node test/meta.mjs clown --save       # EDHREC / Commander Spellbook data for a fixture (the test page reads it)
python3 -m http.server 8766            # then open http://127.0.0.1:8766/test/ui.html to see the panel
```
`test/fixtures/clown.txt` holds the reference numbers Mythic+ shows for that deck.

## How the scores work
**Overall** = Power × 0.5 + Mana Health × 0.25 + Deck Health × 0.25 (Mana and Deck Health only if EDHREC data is unavailable).

| Mana check | Rule |
|---|---|
| Land count | Frank Karsten: 31.42 + 3.13 × avg MV − 0.28 × cheap ramp/draw; recommended range ±1; −15 per land beyond it |
| Color balance | colored pip share vs colored source share, −5 per source under 10 for a used color |
| Commander cast | 10,000 simulated games from opening hands with 3+ lands, drawing on turn 1; score = chance to cast it on curve. Mana rocks tap the turn they come down |
| Ramp | weighted for cost: MV 0–2 ×1, MV 3 ×0.7, MV 4+ ×0.4, rituals ×0.5; 10 effective ramp = 100 |
| Tapped lands | −8 per always-tapped, −2.5 per conditionally tapped land |
| Colorless lands | −12 per land that makes none of your colors |
| Fetch targets | each fetch needs 3 targets |
| Mana Health | weighted mean (land count, colors, commander ×1.5; ramp, tapped ×1; colorless, fetch ×0.5) |

**Power** (our own model, `src/core/insights.js`) = Deck DNA × 0.65 + card quality × 0.13 + cEDH signature × 0.12
+ structure × 0.10, plus up to +3 when the commander is popular in cEDH on EDHREC.

| Part | Rule |
|---|---|
| Card quality | Game Changers count fully; other cards by how often EDHREC sees them in cEDH decks (30% = full marks) |
| cEDH signature | cEDH play rate × (1 − general popularity from Scryfall's EDHREC rank): cEDH-specific cards score, staples like Sol Ring don't |
| Structure | average of the five power metrics: MV 3.5→0 / 1.5→100, 10 tutors, 5 combos, 20 interaction, 8 fast mana |
| Deck DNA | similarity to four reference profiles we define (Homebrew, Precon, Optimized, cEDH) over quality, signature, structure, Game Changers, fast mana, tutors and curve; power-weighted mix of their levels |

Data sources, all public and cached for a week: Scryfall (cards, tagger roles, popularity),
EDHREC JSON pages (top cEDH cards, the 30 most played cEDH commanders' cEDH card lists, the deck's
commander: bracket counts and popular themes), Commander Spellbook (complete and near combos).
The cEDH play data takes about 30 requests the first time (10–15 s), then nothing for a week.

**Strategy** (Deck Health) flags dependencies one answer can shut down: top-heavy curve without ramp, 35+ creatures
with little protection, 25+ non-ramp artifacts, a graveyard plan without recursion, 5+ cards that need the commander,
fewer than 2 finishers and no combo. −22 per flag.

**Manabase packages** (Mana tab): `src/core/manabase.js` picks lands for the deck's colors from Scryfall's Commander
lands (most played first, cached a week per color identity) up to a price per land (Eco $1, Budget $5, Optimized $40,
Premium $150, Unlimited). Untapped and on-color lands rank up, restricted "any color" lands are left out, utility lands and
locked lands stay, basics fill the rest by pip share, and the land count follows the recommended range. Predicted Mana
Health reruns our analysis with the package. Export as TXT or CSV; the deck itself is never changed.

**Themes** come from card-text rules (Spellslinger, Graveyard, Tokens, Equipment, typal …); % is the share of
nonland cards; archetypes (Aggro, Control, Midrange, Big Mana, Good Stuff) come from curve, creatures, ramp and staples. Themes that are popular for the commander on EDHREC are marked and ranked up.

Card roles (ramp, tutor, removal, counterspell, draw, sweeper, protection, recursion, graveyard-hate,
win-condition) come from Scryfall's tagger tags. After install, the extension downloads a **card role
index** in the background: every Commander-legal card name per tag, as compact CSV (about 80 requests,
1.5 minutes, 360 KB, refreshed weekly). It resumes where it stopped if the browser suspends the
background page, and an open deck page or the popup keeps it going. Until it is complete, roles are
estimated from card text (close to the tags on the test decks) and the score card shows "refining roles…".
The castability simulation is seeded from the deck list, so the same deck always gets the same numbers.

The analysis window copies the Mythic Tools layout and measured styles, with "our estimate" wording so the
numbers are not mistaken for Mythic's. Fast mana is a fixed list in `src/core/classify.js`.

Against the Clown reference deck (Mythic in brackets): Overall 67 (70), Power 55 (61), Mana Health 71 (74),
Deck Health 86 (83), card quality 54 (53), cEDH signature 36 (36), DNA Optimized 74% (80%), Precon 43% (40%),
Homebrew 21% (23%), cEDH 1% (34%); tapped lands, colorless lands, fetch targets, opening hand and land drops
match. Commander cast is lower (69% vs 83% on curve): Mythic's simulation is more generous with ramp.
The card quality and signature scales are fitted to that one deck.

## Layout
```
src/core/       scryfall.js (data + roles), parse.js (decklists), classify.js, math.js, analyze.js
src/content/    sources.js (read deck pages), content.js (button + drawer)
src/ui/         panel.js (shared panel)
src/popup/      paste-a-list popup
src/background.js   network and cache (Chrome service worker / Firefox event page)
manifest.base.json, build.mjs
```
