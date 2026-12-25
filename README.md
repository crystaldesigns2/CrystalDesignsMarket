# Crystal Designs

A Discord-first classic Roblox shirt marketplace bot. The shop, product management, order records, redemption, and owner premium controls run inside Discord.

## Stack
- Node.js 20+
- Discord.js 14
- MongoDB / Mongoose

## Commands
- `/product create` — add a classic Roblox shirt using its numeric catalog asset ID and Robux price.
- `/shop` — browse the server's active shirt catalogue.
- `/purchase product-id` — create a pending order and open the Roblox classic-shirt listing.
- `/redeem code` — redeem a temporary one-use code after trusted purchase verification has issued it.
- `/owner premium activate` — global bot owner grants premium to a server (optional duration; omit for lifetime).
- `/owner premium deactivate` — global bot owner revokes premium.
- `/owner premium status` — inspect a server's premium status.

## Setup
1. Create a Discord application and bot in the Discord Developer Portal.
2. Create a MongoDB database.
3. Copy `.env.example` to `.env` and set `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `MONGODB_URI`, and `BOT_OWNER_ID`.
4. Run `npm install`, then `npm run check`, then `npm start`.
5. Invite the bot with the `bot` and `applications.commands` scopes.

## Purchase verification status — intentionally fail-closed
Roblox classic-shirt ownership does not establish that a user purchased a specific shirt through a particular Discord order. The current build creates pending orders and displays the Roblox catalog link, but **does not issue redemption codes or product keys** until a trusted Roblox transaction source is integrated. Screenshots, user-submitted transaction IDs, and ownership checks are not accepted as payment proof.

The code issuance function requires an order already marked verified with a verification timestamp. Once an official, trusted transaction source is available, it can call that function after matching the buyer, shirt asset, amount, and order. Codes are stored as SHA-256 hashes, expire after 10 minutes, are bound to the purchasing Discord user and server, and can be redeemed once. Product keys are generated only during successful redemption.

## Security
- Keep `.env` private and never commit tokens or database credentials.
- Only `BOT_OWNER_ID` can use global premium controls.
- Product creation requires Manage Server permission or the global bot owner.
- Redemption codes are random, hashed at rest, user/server-bound, time-limited, and single-use.
