# Crystal Designs

A Discord-first, multi-server marketplace bot. All customer and server administration flows are designed to run inside Discord; this repository does not include a web dashboard.

## Stack
- Node.js 20+
- Discord.js 14
- MongoDB / Mongoose
- Railway deployment

## Current foundation
- Multi-guild configuration and isolated guild-scoped records
- Interactive `/setup` wizard and resumable setup state
- Free, Premium and Custom plan model
- Premium durations: 1, 3, 12 months and lifetime
- Custom includes Premium features plus customer branding
- Product, order, subscription, points and audit data models
- Permission-checked owner and staff command framework
- Payment-provider adapters are deliberately fail-closed until official credentials, endpoints and webhook verification rules are configured

## Setup
1. Create a Discord application and bot in the Discord Developer Portal.
2. Enable the Server Members Intent only if you later add features that require it. Message Content Intent is not needed for slash-command workflows.
3. Copy `.env.example` to `.env` and fill in the required values.
4. Create a MongoDB database and set `MONGODB_URI`.
5. Install dependencies with `npm install`.
6. Start locally with `npm start`. The bot registers its slash commands globally on startup, so they appear in every server it is in.

## Railway
Deploy this repository to Railway, add the environment variables from `.env.example`, and deploy. Attach a Railway Volume and set `STORAGE_DIR` to its mount path if you plan to store uploaded product files locally. For production-scale downloads, use durable object storage rather than relying on an ephemeral container filesystem.

## Important integration notes
- Roblox Gamepass ownership alone is not proof that a purchase was made through a particular store. The purchase-verification flow must use a trusted transaction source and reconcile the buyer, gamepass, product and order before delivery.
- Dock account linking and Clearly Dev order verification require their current official API/webhook contracts. Do not paste secrets into source code or Discord.
- Never deliver a product based only on a user-submitted screenshot or an unverified ownership claim.
- Subscription expiry and loyalty balances are stored per server. The loyalty rule is 1 Robux or £1 actually paid = 1 point; do not award points for free orders, discounts not paid, or unverified transactions.

## Security
Keep `.env` private. Rotate any credential that is accidentally committed. Use least-privilege Discord roles and restrict global owner commands to `BOT_OWNER_ID`.
