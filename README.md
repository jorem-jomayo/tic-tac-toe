# Games: Tic Tac Toe, Chess and UNO

Games that can be played **solo/offline** or **online** against other players: Tic Tac Toe, Chess and UNO. No game server of your own is needed for online play: messages pass through public MQTT relays.

## Choose how you want to play

| I want to… | Do this |
|---|---|
| Play alone or with someone on the same device | Double-click `index.html`. |
| Challenge someone online, **quickly, right now** | [Option A: VS Code Port Forwarding](#option-a--vs-code-port-forwarding-fastest) |
| Challenge someone online, **with a permanent link** | [Option B: GitHub Pages](#option-b--github-pages-always-online) |

## LAN play (same Wi-Fi/router, no internet needed)

1. On the host PC, open this folder in a terminal and run `npm.cmd install` (once, needs internet).
2. Run `node serve.js`. If Windows Firewall asks, allow Node.js on private networks (ports 8080 and 8081).
3. On **both** devices, open the `http://192.168.x.x:8080` address shown (not `localhost`).
4. One player: **Online → Start → Host Game**. The other: open the invite link or enter the room code.

In LAN mode the host PC acts as the relay. Messages are not encrypted over plain `http://`.

## Tic Tac Toe

Board sizes: **3×3** (3 in a row), **5×5** (4 in a row), or **7×7** (5 in a row). You can play a friend on the same device, the computer, or online.

A round is a draw as soon as no line can still be completed (every possible line already has both X and O), even if empty squares remain.

**Win limit:** before starting, choose **Off**, **First to 3**, **5** or **10**. The first player to reach that many round wins ends the match, and **New match** starts again from 0-0. In an online game the host chooses it.

**New game (online):** when either player presses **New Game**, the other player sees **Accept / Decline**. The board and scores reset only if they accept. Pressing the button again cancels your request.

## UNO

In the lobby, press **UNO**. You can play against 1–9 computers, or host an online room and choose exactly how many players (**2 to 10**, including you). Share the invite link or the room code; players join from **Join online**. In the room, the host can **Add computer** and then **Start game**. Nobody can join after the game starts.

Rules: match the colour or the number/symbol. **Skip**, **Reverse** (acts as Skip with 2 players), **+2**, **Wild**, and **Wild +4** (only when you have no card of the current colour). If you cannot play, draw one card; if it fits you may play it, otherwise your turn passes. Press **UNO!** when you have 2 cards or fewer. If someone reaches 1 card without calling it, any player can press **Catch!** to make them draw 2. The first to empty their hand wins the round, but **the game does not stop there**: everyone who finishes is out (with a #1, #2, #3… rank) and the rest play on until only one player is left. That last player is the loser. Then the host can start the **Next round**.

**Modes:** choose **Classic** or **Stacking** before starting (online, the host can still change it in the room). In **Stacking**, a **+2** can be answered with a **+2** and a **+4** with a **+4**; the total passes to the next player, and whoever cannot (or chooses not to) stack draws it all and loses the turn. A +2 and a +4 cannot be mixed. When answering a +4, the "no card of the current colour" limit does not apply.

The host's browser deals the cards and checks every move; other players only receive their own hand. If a player leaves, their cards go back into the deck.

## Chess

In the lobby, select **Chess** to play on an 8×8 board. It can be played offline against another player or the computer (**Easy**, **Normal**, or **Hard**: higher levels search more moves), and it can also be played online. Choose a piece, then choose a legal square to move it. The game is a draw by stalemate, insufficient material, threefold repetition, or the 50-move rule.

---

## How to play online

**Host:**
1. Open the game link.
2. Select **Online** → press **Start** → **Host Game**.
3. Press **Copy invite link** and send it to the other player.

**Opponent:**
1. Open the invite link and press **OK**. New players set up a profile and press **Save** before joining.
2. If you do not have the link, enter the 8-character **room code** (for example, `K7M2PQ4X`) in **Join**.

You are **X** and the opponent is **O**. Your profile picture and name are visible to each other while playing.
A draw adds to the **Draws** count on the scoreboard. In Tic Tac Toe, a new round then starts automatically after a short delay.
If the opponent leaves or the connection drops during a game, you can choose **Stay** to keep the final board and scores on screen (for example, to take a screenshot) or **Leave room** to return to the lobby. After choosing **Stay**, press **Quit** when you are done.

You can choose **Timed** before starting and select **15, 30, or 60 seconds** per turn. When time expires, the opponent wins the round. In an online game, everyone uses the timer mode and duration selected by the host.

The game includes sound effects for button presses and moves, plus distinct sounds for wins, losses, draws, and opponent disconnects. Press ⚙ in the upper-right corner to turn sound off or change the theme (System, Light, Dark); the browser remembers both.

In Tic Tac Toe, each new round alternates who starts (it is not always X). In an online game, the host decides and validates every move, so an opponent cannot cheat by sending a fake board or illegal move.

You can also use the keyboard: press Tab to reach the board, use the arrow keys to move between squares, and press Enter or Space to select.

**Game chat** is available during an online game. Messages are limited to 300 characters. Do not send sensitive information: online messages pass through public relays, and they are encrypted only with a key made from the room code.

While the page is open, the game periodically checks for updates. When an update is available, it shows **Refresh** or **Later**. The page does not reload automatically, so the current match is not interrupted.

---

## Option A — VS Code Port Forwarding (Fastest)

This is not a permanent deployment: the game runs on your PC, and VS Code creates a public link to it through the **Ports** panel. VS Code and the server must remain running while playing.

1. In VS Code, select **File → Open Folder...** and open the game folder.
2. Open the terminal with **Terminal → New Terminal**.
3. Run:

```bash
node serve.js
```

You will see `games running at http://localhost:8080`. Do not close the terminal; stopping the server stops the link.

4. Open the **Ports** tab below VS Code. If it is not visible, select **View → Terminal**, then **Ports**.
5. Check whether port `8080` is already in the Ports list. If it is, use the existing entry. If it is not, select **Forward a Port**, enter `8080`, and press Enter.
6. Find `8080` in the Ports list and change **Port Visibility** to **Public**. If VS Code asks you to sign in, sign in to enable forwarding.
7. Copy or open the **Forwarded Address** for port `8080`. Use the forwarded link, not `localhost`, to open the game.
8. Select **Online → Start → Host Game**, then send the opponent the invite link shown by the game.

If `node is not recognized` appears, install Node.js LTS from https://nodejs.org, reopen VS Code, and repeat these steps.

---

## Option B — GitHub Pages (Always Online)

No server needs to run on your PC.

### Easier: use the website with no Git
1. Go to https://github.com/new, enter a repository name such as `tictactoe`, select **Public**, then select **Create repository**.
2. Select **uploading an existing file** and upload:
   `index.html`, `style.css`, `script.js`, `relay.js`, `mqtt.min.js`, `uno.js`, `config.js`, `favicon.svg`, `AlmostAlmost-4x.gif`, `GIGACHAD-4x.gif`, `NOOOO-4x.gif`, and `gg-4x.gif`.
3. Select **Commit changes**.
4. Go to **Settings → Pages**. Under **Source**, select **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
5. Wait about 1 minute. The link will appear as `https://<username>.github.io/<repo>/`.

### Using Git
```bash
git init
git add index.html style.css script.js relay.js mqtt.min.js uno.js config.js favicon.svg AlmostAlmost-4x.gif GIGACHAD-4x.gif NOOOO-4x.gif gg-4x.gif
git commit -m "tic tac toe"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```

Then follow steps 4 and 5 above. The repository must be **Public** if you use a free GitHub account.

---

## Your Profile

- The welcome screen appears whenever you open the game. Press **OK**; new players set up a profile and press **Save** before starting. On first-time setup, change the default display name; an avatar is optional. Press the chip in the upper-right corner at any time to edit your profile.
- Choose an emoji and color, or select **Upload photo** for a custom picture.
- Your profile is saved in the browser.

## What does the badge below the title mean?

It shows where the game is running. Hover over it for details.

| Badge | Meaning | Can another player join? |
|---|---|---|
| 🟣 Dev Tunnel | Running through VS Code Port Forwarding / Dev Tunnel | Yes |
| 🟢 GitHub Pages / Codespaces | Hosted on GitHub | Yes |
| 🔵 Custom host | A different website | Yes |
| 🟡 Local (this PC) / Local network / Local file | Only you or your Wi-Fi network can open it | **No** |

If the badge is yellow, open the game through a Dev Tunnel or GitHub Pages link before inviting someone.

---

## Troubleshooting

| Problem | Solution |
|---|---|
| VS Code: `Unable to forward localhost:8080. The host may not be available or that remote port may already be forwarded.` | Check whether port `8080` is already in the **Ports** list. If it is, use its **Forwarded Address** and do not forward it again. If it is not, confirm that the server terminal is open and that you see `games running at http://localhost:8080`. |
| VS Code log: `authorization_pending` or asking for a GitHub device code | Open `https://github.com/login/device`, enter the code shown by VS Code, and approve access. Never share the code. If it expires, cancel forwarding and try again. |
| No one can open my invite link | Check the badge. If it is yellow, use a forwarded or GitHub Pages link. |
| The opponent cannot open the forwarded link | Make sure the forwarded port is **Public** and that VS Code and the server terminal remain open. |
| "Room not found" | The code is incorrect or the host closed the game. Start **Host Game** again. |
| "Could not connect" after 15 seconds | The host may be offline, or the network blocks the relays. Try a phone hotspot. |
| "Cannot reach the relay servers" | The network blocks the public relays (`mqtt.eclipseprojects.io` on port 443, `broker.emqx.io`, `broker.hivemq.com`, `test.mosquitto.org`). Try mobile data or a phone hotspot. |
| "Online play needs a secure page" | Open the game with an `https://` link (GitHub Pages or a dev tunnel), or use LAN mode. |
| "The connection library could not load" | Upload `mqtt.min.js` together with the other files, then refresh with **Ctrl+Shift+R**. |
| Nothing changes after changing the code | Refresh the page with **Ctrl+Shift+R**. |
| Profile picture upload does not work | Use JPG or PNG. Some browsers cannot read HEIC files. |

---

## Files

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `script.js` | The game |
| `relay.js` | Online play through MQTT relays |
| `mqtt.min.js` | The MQTT library used by `relay.js` (kept local so it does not depend on a CDN) |
| `uno.js` | The UNO game |
| `config.js` | Connection settings; set `brokers` in `window.TTT_CONFIG` to use other relays |
| `serve.js` | Small server for VS Code Port Forwarding and LAN play |
| `package.json`, `package-lock.json` | Packages needed for LAN play |
| `favicon.svg` | Icon shown in the browser tab |
| `AlmostAlmost-4x.gif`, `GIGACHAD-4x.gif`, `NOOOO-4x.gif`, `gg-4x.gif` | Reaction GIFs for near-wins, results, and good-game reactions |
| `README.md` | This guide |
