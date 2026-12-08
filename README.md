# Silent Night, Chaotic Night

A mobile-first multiplayer Christmas party game website. No accounts, external services or npm dependencies required.

## Run on your computer

1. Install Node.js 20 or newer from https://nodejs.org/.
2. Clone this repository or download and extract it.
3. On Windows, double-click `START-WINDOWS.bat`, or run `npm start`.
4. Open `http://localhost:3000`.

## Play on everyone's phones

Connect all phones and the server computer to the same Wi-Fi. Find the server's local IPv4 address (on Windows, run `ipconfig`), then open `http://YOUR-IP:3000` and share the room link. Allow Node.js through the private-network firewall if prompted. Keep the server running.

## Games

- **Santa's Sabotage:** 48 mission templates, random targets, difficulty/style filters, private missions, completion tracking, optional exact-text accusations and final reveal.
- **Wink Killer:** Secret Grinch, elf and optional Santa detective roles, elimination reports, accusations and automatic win detection.
- **Christmas Charades:** 48 prompts, random teams, actor rotation, private prompts, timed rounds and team scores.

## Deployment

Deploy to a Node-compatible host such as Render or Railway with `npm start`. The server binds to `0.0.0.0` and uses the `PORT` environment variable. Use a single server instance and HTTPS through the hosting platform. GitHub Pages cannot run the multiplayer backend.

Rooms are stored in memory, reset on restart and expire after 12 hours of inactivity. No database, production rate limiting, QR code, manual teams, majority vote or host recovery is included in this MVP. Game state is polled every 1.2 seconds; private state is returned only to the authenticated player before final reveal.

## Tests

Run `npm test` for API tests covering all three games, role privacy, access control, scoring and room reuse. Browser behavior has not been verified by automation.

## Accounts and special powers

Create an account using a nickname and password (8–128 characters), or log in using the same nickname and password. Logging into an existing room restores your player identity, secret role, room spin count and powers. Passwords are salted and hashed with scrypt; plaintext passwords are not stored. Accounts are in memory by default; optionally set ACCOUNTS_FILE to a writable path on persistent storage. Free Render does not provide persistent local storage, so both accounts and rooms reset on restart unless durable storage is separately configured. Use HTTPS for public deployment, and a unique password for this game.

Room spins independently award Choppolos Blessing (5%) or Mimidgets Glove (5%), with no bonus on the remaining 90%. The original normal and sudden-death wheel odds are unchanged. Blessing gives optional shot invitations to two different other players; Glove transfers one pending result to the holder. Pending results can be cleared or skipped by their owner. Powers and counts are room-scoped, not global. Guest wheels remain local and do not award multiplayer powers.
