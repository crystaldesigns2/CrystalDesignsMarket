require("dotenv").config();
const { REST, Routes } = require("discord.js");
const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
if (!token || !clientId) throw new Error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required.");
const { SlashCommandBuilder } = require("discord.js");
const commands = [
  new SlashCommandBuilder().setName("product").setDescription("Manage classic Roblox shirt products")
    .addSubcommand(s => s.setName("create").setDescription("Add a classic shirt to your catalogue")
      .addStringOption(o => o.setName("name").setDescription("Product name").setRequired(true).setMaxLength(100))
      .addStringOption(o => o.setName("description").setDescription("Short description").setRequired(true).setMaxLength(1000))
      .addStringOption(o => o.setName("shirt-asset-id").setDescription("Numeric Roblox classic shirt asset ID").setRequired(true))
      .addIntegerOption(o => o.setName("robux-price").setDescription("Price in Robux").setRequired(true).setMinValue(1))),
  new SlashCommandBuilder().setName("shop").setDescription("Browse the classic shirt catalogue"),
  new SlashCommandBuilder().setName("purchase").setDescription("Start a classic shirt purchase")
    .addStringOption(o => o.setName("product-id").setDescription("Product ID shown by /shop").setRequired(true)),
  new SlashCommandBuilder().setName("redeem").setDescription("Redeem a one-time delivery code")
    .addStringOption(o => o.setName("code").setDescription("Temporary code sent to you by DM").setRequired(true)),
  new SlashCommandBuilder().setName("owner").setDescription("Global bot owner controls")
    .addSubcommandGroup(g => g.setName("premium").setDescription("Manage server premium access")
      .addSubcommand(s => s.setName("activate").setDescription("Grant premium to a Discord server")
        .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true))
        .addIntegerOption(o => o.setName("days").setDescription("Duration in days; omit for lifetime").setMinValue(1).setMaxValue(3650)))
      .addSubcommand(s => s.setName("deactivate").setDescription("Revoke premium from a Discord server")
        .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true)))
      .addSubcommand(s => s.setName("status").setDescription("Check a server's premium status")
        .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true))))
].map(c => c.setDMPermission(false).toJSON());
new REST({ version: "10" }).setToken(token).put(Routes.applicationCommands(clientId), { body: commands })
  .then(() => console.log("Slash commands deployed."))
  .catch(error => { console.error(error); process.exit(1); });
