# Bridger vs. Malcolm · Realtor Rivals

Two Northern Minnesota real estate agents. One lake. A suspicious number of raccoons.

[Play on GitHub Pages](https://malcolmkwallaker-cyber.github.io/realtorasst./) or open `index.html` locally. The self-contained `dist/realtor-rivals.html` also runs offline. No install, account or credentials are needed to play.

## Two ways to play

**Closing Rush** is a one-minute drive. Move between lanes with Left and Right, A and D, a click on either side or a swipe. Collect three keys to sell a house. Consecutive pickups build a multiplier up to 5×. A bolt gives 4.5 seconds of automatic pickups. Hitting a roadblock costs up to 200 points. Try to beat your best on this device. Both cars handle the same way.

**New Season** pits you against the other agent for 24 working days, April through June. Most homes sold wins. Commercial deals earn cash and score separately. Pick Easygoing for a first run, Standard for a competitive season or Cutthroat for a challenge.

- Start with Call Leads. Earn warmth to book appointments. Check the Pipeline for people at risk and follow up promptly after open houses.
- Show buyers homes or pitch sellers. Write offers, negotiate, fix inspection issues and close sales when the waiting period ends.
- Choose a menu action or select a building twice. The Next button highlights a useful move. Collect the gold key for $500 each day. Consecutive S ranks pay $250, $500, $750 and then $1,000 in shop cash per round.
- Open Crew for your daily power. Malcolm's Viral Video can book a buyer tour if the pipeline has room. A strong first lake showing can lead directly to an offer. Bridger's Power Close can move a lead a stage.
- Visit one mentor each day. Brad helps with financing, Jeff unlocks commercial opportunities, Parker Pemberton rallies the team for extra leads and Jordan Hess warms up cold prospects. Trigger All Hands with Parker or Callback Blitz with Jordan to unlock them for future seasons. Jordan needs at least three visits before Callback Blitz can trigger.
- Spend earnings on gear, offices and toys. The AI Assistant adds energy, the showing assistant handles two buyers and the transaction coordinator can reduce closing delays.
- Win listing battles and month-end showdowns. Watch for Bigfoot, lake weather, wild referrals and the final showdown against the Mega Team. Earn 19 achievements and unlock six more agents.

The game uses fictional scenarios, prices and commissions for entertainment.

## Controls and saves

Use arrows or WASD and Enter or Space. Buttons also accept clicks and taps. In portrait mode, the optional gamepad uses A to select and B to go back. Landscape gives you more room. Esc goes back or pauses. M toggles sound. F toggles full screen on supported browsers.

| Map key | Action |
| --- | --- |
| Left / Right | Leads, Deals or Crew |
| N | Highlight the next suggested action |
| K | Collect today's gold key |
| P / T | Pipeline or stats |
| B | Shop |
| Z | End day |

Local browser storage holds your season, records, achievements and sound preference. Continue resumes the last checkpoint. Leaving a timed round can forfeit that round. Starting over asks first. Closing Rush has its own best score and leaves the season alone. A local file and the hosted game can have different save storage. Clearing site data removes local progress.

## Development

The browser version is vanilla JavaScript and Canvas. Open `index.html` directly. The fonts and artwork are local. No secrets, database or remote assets are required. The existing optional cloud integration is disabled.

From the game directory, run `npm test` with Node.js to rebuild the offline copy, verify JavaScript syntax, check saves and scoring, and simulate all character and difficulty combinations. Run `node tools/bundle.js` to rebuild just the standalone HTML. For the optional Electron wrapper, run `npm install` and `npm run desktop`. Desktop packaging commands are `npm run dist:mac` and `npm run dist:win`.

The authoring branch is `claude/bridger-malcolm-realtor-game-2ug5sk`. Its existing deploy-game workflow rebuilds the bundle and publishes the contents of `game/` to `gh-pages`. Work on a separate non-deploying branch for unpublished changes. The workflow watches changes under `game/` on `main` and `claude/**`. Bump script version tags in the entry page when shipping changes.

### Source guide

- `src/engine.js`, `input.js`, `ui.js` and `audio.js` handle scenes, pausing, controls, menus, sound and music.
- `src/data.js`, `data2.js`, `state.js` and `save.js` define the season, abilities, events, pipeline, rival and persistence.
- `src/art.js`, `town.js`, `miniArt.js` and `sprites.js` draw character portraits, the animated town and the arcade challenges.
- `src/scenes/` contains the menus, map, shop, mini-games, duels, Closing Rush and results.
- `src/art/` includes the original generated lake illustration and local Bungee and Barlow Semi Condensed webfonts. The font licenses are included there and embedded in the offline copy.
