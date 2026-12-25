# Crystal Designs Market

A Discord-first marketplace for classic Roblox avatar shirts. Product management, storefront publishing, customer reviews and marketplace reporting are managed through Discord.

## Commands
- /setup — configure a server marketplace.
- /store view — view the product catalogue.
- /store publish — publish the storefront panel.
- /store product-create — create a product.
- /settings reviews-channel:#channel — choose where verified buyer reviews are posted.
- /review order-id:<id> rating:<1-5> comment:<text> — submit one review for a verified purchase.
- /analytics overview — manager-only server analytics.
- /analytics product product-id:<id> — manager-only product analytics.
- /owner — global owner controls.

## Reviews
Reviews are accepted only when the order belongs to the submitting Discord user and is marked verified or delivered with a verification timestamp. A database unique index permits one review per order. Reviews are posted to the configured reviews channel with mentions disabled. A manager must configure the channel with /settings reviews-channel:#channel.

## Analytics
Analytics reports active products, catalogue command views, recorded orders, verified/delivered orders, review totals and average ratings. Product views represent catalogue requests handled by the bot; they are not unique message impressions. Discord URL buttons open Roblox directly, so their clicks cannot be measured by this bot without a separately hosted redirect service. Roblox purchases are not counted as verified sales unless an official trusted transaction verifier updates the order.

## Security
- Keep .env private; never commit bot tokens, MongoDB credentials or provider secrets.
- Only the configured global owner can use global owner controls.
- Product management and analytics require the configured staff role or Administrator permission.
- Reviews require a matching verified order owned by the submitting Discord user.
- Reviews are limited to one per order by a MongoDB unique index; comments have strict length limits and posted messages disable mentions.
- Product and order lookups are scoped to the current Discord server.
- Payment adapters intentionally fail closed. Roblox ownership, screenshots and user-pasted transaction IDs are not accepted as payment proof. No redemption key should be issued until a trusted transaction source has verified the exact buyer, shirt, amount and transaction.

## Setup
1. Create a Discord application and bot.
2. Create a MongoDB database.
3. Copy env.example to .env and set DISCORD_TOKEN, DISCORD_CLIENT_ID, MONGODB_URI and BOT_OWNER_ID.
4. Run npm install, npm run check, then npm start.
5. Invite the bot with the bot and applications.commands scopes. Ensure it can view/send messages and embed links in the reviews channel.
