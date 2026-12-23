# Dinosaur by Committee

One dinosaur. Up to eight brains. A co-op party game for the TV, played with your phones.

Everyone scans a QR code and gets a different bit of the same T. rex: a leg, the tail, the jaws, the tiny arms, the bottom. Then you all try to eat breakfast.

Best with 4 to 8 players. It works with fewer, but each person gets more parts.

## Play

1. Open the game's web page on the TV, or on a laptop plugged into it, and press **Play on this screen**.
2. Everyone scans the QR code with their phone camera, types a name and joins.
3. Try your buttons. Your part of the dinosaur is painted in your color.
4. The first person to join is the captain. Their phone has the Start, Go and Next buttons.

Your parts are shuffled before every objective.

| Part | Buttons | Job |
| --- | --- | --- |
| Left leg, right leg | Step | Take turns to walk. The same leg twice is a stumble. |
| Tail | Lean left, lean right | Stops the dinosaur falling over |
| Neck | Up, down | Aims the head |
| Jaws | Bite | Hold to grip, let go to drop |
| Tiny arms | Wiggle | Tickling, dancing |
| Bottom | Toot | Jumps forward |
| Big mouth | Roar, turn | Noise, and which way you face |

If the dinosaur falls over, everybody taps to get up.

## Put it online with GitHub Pages

Phones can only join when the game is on a website. GitHub hosts it for free:

1. On github.com, create a new **public** repository, for example `dinosaur-by-committee`.
2. Choose **uploading an existing file**, then drag in `index.html`, `style.css`, `README.md` and the `js` folder. Commit.
3. Open **Settings > Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**.
4. After a minute or two the game is at `https://YOUR-NAME.github.io/dinosaur-by-committee/`. Open that on the TV.

## If something goes wrong

- **A phone can't connect:** give it about 15 seconds, as it tries a second route by itself. Then refresh the page on the phone. You keep your place.
- **A phone goes to sleep:** its parts are handed to someone else until it comes back.
- **The TV's browser struggles:** use a laptop with an HDMI cable, or cast a laptop's browser tab.
- **No sound:** click anywhere on the TV page once. Browsers block sound until you do.

## Try it without phones

On the TV page, press any of these keys, then Enter to start: `A` `D` legs, arrow keys for tail and neck, `Space` bite, `W` wiggle, `T` toot, `R` roar, `F` turn.

## How it works

Plain HTML, CSS and JavaScript, with nothing to build or install. The TV runs the whole game and phones only send button presses.

- `js/levels.js`: the ten objectives. Add your own here.
- `js/dino.js`: how the dinosaur moves and looks
- `js/host.js`: the TV
- `js/phone.js`: the controller
- `js/net.js`: the connection between them

The page loads two small libraries from a public CDN (PeerJS and qrcode-generator) and fonts from Google Fonts. Phones reach the TV through PeerJS's free public service, or through public MQTT relays (EMQX, HiveMQ) if that is blocked. Only nicknames and button presses are sent, but the relays are public, so don't use anything private as a nickname.
