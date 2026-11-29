# Realtor Rivals 1.1.0: Playtest 2 checklist

Based on the April to June Bridger playtest of the live GitHub Pages game. This
update starts from the released game, not the separate North Season redesign
in PR #13. It keeps the existing characters, unlocks, mentors and Minnesota
writing. Test data uses disposable browsers and profiles.

| Playtest items | What changed |
| --- | --- |
| 1 | Local pass-and-play; two independent agent pipelines, one shared market seed, alternating days, and a combined result. |
| 2 | **Open: true online leaderboard.** GitHub Pages is a static host; no authorized shared scoreboard service is configured. Score exchange is local and imported scores are explicitly unverified. Do not connect it to the contact capture tables. |
| 3–6 | UTC daily challenge, visible seed on title/season notebook, same-seed replay, and a copyable or downloadable PNG recap. A shared seed synchronizes the market rolls; players' decisions change their results. |
| 7–11 | Rival works a visible pipeline at a difficulty-specific pace and can close at most once a day. Closings are announced during play; a trailing player can get a comeback listing, and the rival slows when far ahead. |
| 12–16 | Showdown stakes listed before play. Free listing battles announced for days 3 and 6, plus player-initiated challenges at 1 energy. Wins score points separately from closed homes. |
| 17–25 | Homes, sales volume and race points in the HUD. Final-day stakes and a two-day closing grace period. Explain holds instead of discarding them. Measurable difficulty, rematch with a new market seed, rival card and career stats, import/export, Race to 10 (16-day limit, four base energy, faster closings), rotating event-appropriate quotes. |
| 26–34 | Slower dialing needle with a prospecting indicator and callbacks. Readable reply clock and scoring, reachable 100%, expanded texts, and season-specific follow-up questions and pacing. |
| 35–44 | Clearer tour windows and direct feature taps, replayable pitches with feedback, wider rhythm windows and tappable lanes, zero follower rewards for a failed edit, reachable open-house ranks and visible star and weather rules. |
| 45–52 | Mouse/touch open houses; Deal Duel does not decay during Listen and uses separate key edges. Winning the deal advances it to pending and explains closing requirements. Replays in the listing battle and more varied, attainable boss rounds. |
| 53–55 | Write Offers explains buyer/listing eligibility without spending when unavailable. Inspection shows property issue and routes into a repair minigame. Power Close costs 1 energy, requires choosing a lead, advances one stage, and does not waive inspections or financing. |
| 56–65 | Expanded nonrepeating season names with distinct IDs for older saves; actual follow-up details, explicit detour and financing effects, before/after prices, negotiated price reason, and rotating rival commentary. |
| 66–75 | Outcome-based result copy, payoff shown for sellers and buyers, fuller modal text, inspection sign-off feedback, transparent final stats and a season story notebook. |
| 76–83 | Car arrival cannot oscillate past its target. Mentor visits resolve once, each uses its own cost and cooldown, and the other mentors remain available. Buffered key edges, single-pointer activation, modal input no longer reaches the map. Daily labels rebuild immediately; rank screen clears without a second dismissal. |
| 84–92 | Dedicated rank packing, consistent intros, Follow-Up opens without a full-screen blank fade, full boss name, room between unlock toast and heading, version display, date banner off the menu, energy reason and consistent availability. |
| 93–100 | Stable shop order and owned states, named office prerequisites and numeric effects. Season notebook records sales, minigames and rival results; archive stores up to 50 recent seasons separately from the top ten. Pipeline shows activity time, warmth numbers and a due/at-risk filter. |

## Verification

- `node tests/season-race.cjs`: rival pacing, history and settlement, mode rules.
- Chrome tests under `tests/`: core mentor and action paths, keyboard, mouse
  and touch minigames, seed and save replay, pass-and-play handoffs,
  end-of-season history; separate deterministic 24-day browser simulation.
  For Chrome, install or resolve `playwright-core` and set `CHROME_PATH` if
  using system Chrome. The tests use the local HTML, not the public Pages game.
- The simulated Standard season closed 13 player homes versus 7 rival homes
  (18 to 11 on race points). This is one tactical simulation, not measured
  win odds or a substitute for a fresh human playtest.

## Release

The active source branch is `claude/bridger-malcolm-realtor-game-2ug5sk`.
Its workflow builds the bundled HTML and publishes to the same Pages URL.
Open a review branch outside the workflow's publishing branch patterns.
PR #13 changes the same race rules and mentor roster; review that overlap
before merging either branch. A true online board would need a separate
service and privacy and score-integrity decisions before activation.
