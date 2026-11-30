# Self-host North Desk

Requires Python 3.9 or later with SQLite. From the repository root, run the following command.

```sh
python3 northmn-game/server.py --bind 127.0.0.1 --port 8787
```

Open [North Desk locally](http://127.0.0.1:8787/). The same process serves the game, cloud saves, challenge scores and read-only spectators. Ordinary careers continue to work offline.

For an internet deployment, put an HTTPS reverse proxy in front of port 8787 and keep the database on a writable persistent volume. Set its location with `--database /persistent/northdesk.sqlite3`. Keep the database outside the game directory. To use the public static game with this server, pass `--allow-origin https://raw.githack.com` and enter your HTTPS server address in the game. From the self-hosted game, use its own origin.

## Move a career to another browser

Open **Pause → Career saves → Cloud saves**. Connect with a blank recovery code to create a profile, then copy the recovery code somewhere private. On a second browser, connect to the same server with that code and choose **Load server save**. Cloud sync uses revisions. If two browsers write to the same career, the older browser keeps its local snapshot and offers to load the newer server version. Save a manual slot first if you want to keep both versions.

Select **Start spectator sharing** to create a separate viewer link. The spectator sees a low-resolution game frame and deal status, updated about every four seconds during play. **Stop spectator sharing** revokes the link. A viewer code cannot read the full save or submit changes. If you lose the owner recovery code, you can continue from a browser that already holds it.

## Play a two-player office

Each player connects with their own recovery code. In Cloud saves, the first player selects **Two-player office**, enters a name and creates the office from a copy of their career. The other player uses the partner invitation to join. Choose a different file on each browser. Completed observations, stage changes and closings appear with the player’s name on the co-op office ledger. The board combines cash and volume, and an assigned file is reserved until handed back. Open **Phone → Ledger → Co-op office ledger** to refresh or switch assignments. Both players keep their original solo careers.

## Read playtest feedback

Players can submit the three-question form to a connected host from Pause → Playtest feedback. The host can read responses locally with `sqlite3 /persistent/northdesk.sqlite3 "SELECT build,fun,frustrating,change FROM feedback ORDER BY id DESC;"`. Offline players can download their answers. To see build ratings, run `SELECT build, round(avg(stars),1), count(*) FROM ratings GROUP BY build` in SQLite. The rating table stores a per-build pseudonymous identifier and a star count.

A GET request to `/api/ratings?build=BUILD` returns the aggregate score and sample size for that build.

## Invitations and wishlist counts

Players connected to this host can copy a public game invitation from Pause. Another connected player can accept the link on the same host. Each guest account counts once, and five accepted invitations unlock the friend badge. The link contains a public invitation identifier. Recovery codes stay private. The full-release wishlist shows this host’s count when connected. Players can remove themselves. An offline wishlist stays on the device.

## Back up a running server

Use the SQLite backup API to include current transactions.

```sh
python3 -c 'import sqlite3,sys; source=sqlite3.connect(sys.argv[1]); backup=sqlite3.connect(sys.argv[2]); source.backup(backup); backup.close(); source.close()' /persistent/northdesk.sqlite3 /backups/northdesk.sqlite3
```

To restore, stop the process and start it with `--database` pointing to a restored copy in a fresh directory. A request to `/api/status` should return the game name and protocol version. Verify a recovery code in a second browser before retiring the original database. The Daily challenge on the title screen gives everyone the same UTC seed, agent and three workdays. Its save lives separately in each browser. On the results screen, enter the server address and a public nickname to post your score. Submissions close at the end of the following UTC day. The board ranks closings, then volume, then trust. Scores are reported by game clients.
