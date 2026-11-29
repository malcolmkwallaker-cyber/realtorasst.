# Bridger vs. Malcolm: Realtor Rivals

A 16-bit retro arcade game about two rival real estate agents battling to be
the #1 Realtor in Northern Minnesota. SNES/Genesis-inspired pixel art, chiptune
audio, minigames, showdowns, upgrades, save/resume, and a local Hall of Fame.
See [Playtest 2 changes and tests](PLAYTEST-2.md).

## Play it (zero install)

Open `index.html` in any modern browser. That's it — no build step, no server.

### Share it as ONE file

```bash
node tools/bundle.js
```

This creates `dist/realtor-rivals.html` — a single self-contained HTML file
. Email it, text it, AirDrop it, or drop it on any static host
(GitHub Pages, Netlify, a USB stick). It runs offline in any browser on
web, Mac, and Windows.

### Play it online (GitHub Pages)

A workflow at `.github/workflows/deploy-game.yml` auto-deploys the game to
GitHub Pages on every push. Once deployed, share the link:

**https://malcolmkwallaker-cyber.github.io/realtorasst./**

(Requires the repository to be public, or a GitHub plan that allows Pages
on private repos. The single-file bundle at `/dist/realtor-rivals.html`
is also served from the same site.)

## Desktop apps (Mac / Windows)

```bash
cd game
npm install
npm run desktop     # run in an Electron window
npm run dist:mac    # build a .dmg
npm run dist:win    # build an installer .exe
```

## How to play

- **Goal:** score more race points over a 3-month season (April–June). Homes sold and contests both count; ties use home-sale volume.
- **Pick your agent:**
  - **Malcolm** — brown-haired social media wizard. Special: **Viral Video**
    (post a ridiculous video; leads and followers pour in).
  - **Bridger** — red-haired, red-bearded closer. Special: **Power Close**
    (choose one eligible lead to advance one stage for 1 energy).
- **Each day** spend energy on actions: call/text leads, follow up, host open
  houses, film videos, pitch listings, show homes, write offers, negotiate,
  fix inspections, and close sales. Most actions launch a quick mini-game —
  play well and leads move down the pipeline:
  `NEW → WARM → APPT SET → CLIENT → OFFER IN → PENDING → SOLD`
- **Shop:** spend commission on 11 upgrades (drone, CRM, AI assistant,
  transaction coordinator, better vehicle...).
- **Legendary power-ups:** visit **Brad Nolan, The Mortgage Wizard** at the
  bank (Clear to Close — and the rare *Weekend Underwriting* closes every
  pending deal at once) and **Jeff Nobleza, The Commercial King** at the
  plaza (Commercial Takeover unlocks apartments, retail, warehouses,
  portfolios & 1031 exchanges paying 5–20x commissions).
- **Secret characters:** unlock Grandpa Realtor, The Influencer, The
  Veteran, and The Rookie through play, each with unique perks & abilities.
- **Daily weather** (blizzards, fog, heat waves, northern lights...) changes
  what works each day. Snowmobile owners fear nothing.
- **Month end:** boss showdowns drawn from a pool — The Zillow Monster, The
  Luxury King, The Investor, The FSBO Master, plus Dale and Cindy — with
  **The Mega Team** always waiting as the final boss.
- **Dynamic rivalry:** trash talk escalates, and head-to-head **Listing
  Battles** pit both agents pitching the same seller across dialogue,
  market knowledge, presentation, and negotiation.
- **16 achievements** (Coffee Addict, Phone Warrior, Million Dollar
  Monday...) persist across seasons, plus easter eggs: Bigfoot hides in the
  woods, Paul Bunyan sends referrals, trophy walleye grant +20 charisma.
- **Watch out for:** snowstorms, raccoons in the attic, failed septics,
  low appraisals, ghosting leads, greedy sellers, deal-sniping rivals...
  and the occasional deer, bear, or moose at a showing.

**Controls:** Arrow keys / WASD + Enter/Space, or click or tap. `M` mutes.
`Esc` backs out. Progress autosaves each day; finish a season to enter the
Hall of Fame leaderboard.

## Code layout

```
index.html            entry point (loads scripts in order)
src/
  utils.js            palette, math helpers, particles
  audio.js            WebAudio chiptune SFX + music loop
  input.js            keyboard / mouse / touch
  sprites.js          pixel art generated from string maps
  data.js             characters, leads, upgrades, events, bosses, map
  save.js             localStorage save/load + leaderboard
  state.js            game state, pipeline logic, rival AI, day loop
  ui.js               text, panels, menus, popups
  engine.js           game loop + scene manager
  scenes/             title, select, howto, map hub, shop,
                      8 mini-games, boss battles, results
electron/main.js      desktop wrapper
tools/bundle.js       one-file HTML bundler for easy sharing
```

Systems are data-driven (add a lead type, upgrade, event, or boss by adding
an entry in `data.js`) with room for future expansion: more towns and more minigames. Local pass-and-play and shared-seed modes work without a server.
