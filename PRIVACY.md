# Privacy policy

Deck Helper has no servers, no accounts, no analytics and no tracking.

**What it reads.** On deck pages of the supported sites (Mythic Tools, Archidekt, Moxfield) it reads the deck's
card names and title from the page, or from the site's public deck API (Archidekt, Moxfield). In the popup it
reads a decklist you paste.

**Where that goes.** To compute the scores, card names are sent to these public services, and nothing else:

| Service | Sent | Why |
|---|---|---|
| Scryfall (api.scryfall.com) | card names; searches by card role and color identity | card data, roles, prices, land lists |
| EDHREC (json.edhrec.com) | the commander's name | bracket counts, popular themes, cEDH play data |
| Commander Spellbook (backend.commanderspellbook.com) | the deck's card names | finding combos in the deck |

No personal data (name, email, account, browsing history, IP address beyond what any web request carries) is
collected, sent to the developers, or sold. Each service's own privacy policy applies to the requests it receives.

**What it stores.** Card data, the card role index and public EDHREC/Spellbook results are cached in the
browser's extension storage for up to a week, plus your settings and the commander you picked per deck. All of it
stays on your device; "Clear card cache" in the popup or uninstalling removes it.

**Changes.** Changes to this policy are published in this file in the project's repository.
