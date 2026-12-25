require("dotenv").config();
const { Client, GatewayIntentBits, Events } = require("discord.js");
const { validateEnv } = require("./config");
const { connectDatabase } = require("./db");
const setup = require("./commands/setup");
const store = require("./commands/store");
const { commands, body } = require("./register-commands");
const commandMap = new Map(commands.map(c => [c.command.name, c]));
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

// Global commands reach every server the bot is in, including ones it joins later.
async function registerCommands(application, guilds) {
  await application.commands.set(body);
  console.log(`[bot] Registered ${body.length} global slash commands`);
  // Remove older per-server copies, which would otherwise show up twice.
  for (const guild of guilds.values()) {
    await guild.commands.set([]).catch(error => console.error(`[bot] Could not clear commands in ${guild.id}:`, error.message));
  }
}

client.once(Events.ClientReady, async ready => {
  console.log(`[bot] Logged in as ${ready.user.tag}`);
  await registerCommands(ready.application, ready.guilds.cache)
    .catch(error => console.error("[bot] Command registration failed:", error));
});
client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      const handler = commandMap.get(interaction.commandName);
      if (handler) await handler.execute(interaction);
      return;
    }
    if (interaction.isModalSubmit() && await setup.handleModal(interaction)) return;
    if ((interaction.isButton() || interaction.isStringSelectMenu()) && await store.handleComponent(interaction)) return;
    if ((interaction.isButton() || interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu()) &&
      (await setup.handle(interaction) || await setup.handleSelect(interaction))) return;
  } catch (error) {
    console.error("[interaction]", error);
    const payload = { content: "Something went wrong. The error has been logged; please try again.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});
async function main() {
  validateEnv();
  await connectDatabase();
  await client.login(process.env.DISCORD_TOKEN);
}
main().catch(error => { console.error("[startup] Fatal error:", error); process.exit(1); });
