# North Desk Playtest 5

Tested in Chrome on macOS on November 30, 2026. Medium was selected manually. The scene comparisons used a 1427 × 900 CSS-pixel viewport, six-second samples and timestamps from actual world draws. SwiftShader forced software WebGL. The hardware run used Apple M6 Metal. Frame rates vary with the computer and browser.

| Scene | Software FPS | Metal FPS | Software 95th-percentile frame time |
| --- | ---: | ---: | ---: |
| North Desk porch | 54 | 60 | 32 ms |
| North Desk office | 48.2 | 55 | 34 ms |
| Mara’s furnished living room | 52.3 | 59.7 | 41 ms |

The street test held the accelerator and then the handbrake on S Pokegama Avenue. The SUV covered 152 meters, reached 85 MPH and averaged 58.1 FPS on software graphics. Its 95th-percentile frame time was 19 ms. The scene and street checks reported zero WebGL errors. The fresh locally served game displayed Ready in 0.9 s.

## Three-day career

Starting with Medium selected on the title screen, one software-rendered browser session completed Mara Chen’s rambler and Nora and Ben Ortiz’s cabin, including a walkthrough, inspection, settlement and key exchange for each. Continue restored the cash balance, closing count and location after the first deal. The test drove the SUV and played a full timed laser-tag match. It reached both closings and the match result without a JavaScript exception or blocked deal.

The early calibration run on the previous public build (216dec7e) averaged 15.7 FPS in the office and 9.3 FPS inside Mara’s rambler on this same software-rendered browser. A Chrome trace identified multi-second GPU queue waits during transitions from the regional map. The new build rasterizes the 2D map separately on software WebGL.

The automated playthrough used real dialogs, keyboard input and appointment waits. It also positioned the player at test checkpoints. These figures summarize complete active-play intervals of at least one second. Menus and travel curtains suspend sampling. Short stretches between dialogs may have no complete interval. The separate six-second averages include individual slow frames.

| Scene | Sample windows | Lowest FPS | Median FPS |
| --- | ---: | ---: | ---: |
| Outdoors | 1 | 25 | 25 |
| The SW Third rambler | 6 | 25.6 | 53.6 |
| Pemberton North Desk | 2 | 39 | 49 |
| White Spruce cabin | 3 | 40 | 48 |
| Street · SUV | 4 | 18.4 | 53.1 |
| Laser tag | 44 | 20.6 | 60 |

4 of 60 measured windows were at or below 30 FPS. The build has not met the whole-session frame-rate requirement. The slowest window, 18.4 FPS, was at the start of the drive. The first measured windows of the porch, rambler and arena also dipped. No physical phone or Windows laptop was tested.

## Priority checks

- Tested all three rendering pixel-ratio limits at browser DPR 3. Pause displayed the rolling 60-second chart and scene/action hitch history. Live monitoring rendered the paused scene.
- Verified the game minute, animation time and staff positions stayed fixed in Phone, Map, a conversation and Pause, then resumed when closed.
- Used the inside handle to exit each of the 42 loaded listings. Logged all four of Rowan’s observations from the front yard through the normal scoring flow and reached the offer. Also followed the indoor floor route from the back room, exited the front door, logged the roof from its yard sightline and unlocked the offer.
- Placed a buyer on an observation and a bystander at a doorway. Both moved 1.6 meters clear within one simulation second.
- Verified native Chrome pointer capture, responsive drag when capture was denied, and the default pulled-back camera. Browser hosts can deny capture.
- Checked three distinct version 1 autosaves, recovery from a corrupted current entry and storage quota failures. Confirmed a live backup remains available when disk writes fail.
- Checked the office at boot and furnished homes in Grand Rapids, Coleraine, Hibbing and Duluth after streaming.
- Fed the graphics monitor controlled slow-frame samples. Nine seconds kept the preset, interruptions reset the timer, and ten continuous seconds below 20 FPS switched automatic graphics to Low. The on-screen button restored High.
- Regression passes after the priority changes took Mara from file acceptance through her accepted $2,100 inspection credit. The self-hosted server’s seven unit tests passed.
- Opened the published game in Chrome and completed Mara’s arc and Rowan’s exterior fallback. Opened the standalone HTML from disk and completed Mara’s arc with the dialog-pause checks. The copy-paste text is byte-identical to that HTML.
