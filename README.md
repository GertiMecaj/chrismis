# Silent Night, Chaotic Night

A mobile-first multiplayer Christmas party game website. No accounts, external services or npm dependencies required.

## Run on your computer

1. Install Node.js 20 or newer from https://nodejs.org/.
2. Clone this repository or download and extract it.
3. On Windows, double-click `START-WINDOWS.bat`, or run `npm start`.
4. Open `http://localhost:3000`.

## Play on everyone's phones

Share the website link. Each of the nine invited guests selects their name and enters their private password. Gerti controls the shared lobby. No room codes or registration. Re-entering credentials recovers the same player.

## Games

- **Santa's Sabotage:** 48 mission templates, random targets, difficulty/style filters, private missions, completion tracking, optional exact-text accusations and final reveal.
- **Wink Killer:** Secret Grinch, elf and optional Santa detective roles, elimination reports, accusations and automatic win detection.
- **Christmas Charades:** 48 prompts, random teams, actor rotation, private prompts, timed rounds and team scores.

## Deployment

Deploy to a Node-compatible host such as Render or Railway with `npm start`. The server binds to `0.0.0.0` and uses the `PORT` environment variable. Use a single server instance and HTTPS through the hosting platform. GitHub Pages cannot run the multiplayer backend.

Rooms are stored in memory, reset on restart and expire after 12 hours of inactivity. No database, production rate limiting, QR code, manual teams, majority vote or host recovery is included in this MVP. Game state is polled every 1.2 seconds; private state is returned only to the authenticated player before final reveal.

## Tests

Run `npm test` for API tests covering all three games, role privacy, access control, scoring and room reuse. Browser behavior has not been verified by automation.

## Private party accounts and special powers

Fixed roster: Darla, Mela, Zeko, Gerti, Alex, Jora, Maria, Megi, Flonia. Passwords are randomly generated and only salted scrypt hashes are committed. The host is Gerti. Each player has a private game history, current role or mission, wheel count and power inventory. A new guest must join before a game starts; existing players can sign back in during a game.

State is saved atomically to `.party-state.json` (override with `PARTY_STATE_FILE`; use `:memory:` for tests). This includes private session tokens and game state; never commit this file. Render free ephemeral storage does not guarantee data survives restarts/redeploys. For durable persistence use a persistent disk or external database. Optional `PARTY_CREDENTIAL_HASHES` accepts a server-side JSON object mapping each name to `[salt, scryptHash]` to rotate credentials. Use HTTPS.

Room spins independently award Choppolos Blessing (5%) or Mimidgets Glove (5%), with no bonus on the remaining 90%. The original normal and sudden-death wheel odds are unchanged. Blessing gives optional shot invitations to two different other players; Glove transfers one pending result to the holder. Pending results can be cleared or skipped by their owner. Powers and counts are room-scoped, not global. The wheel requires party sign-in.
