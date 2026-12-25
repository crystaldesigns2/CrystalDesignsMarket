require("dotenv").config();
const { REST, Routes } = require("discord.js");
const { body } = require("./register-commands");

async function main() {
  const { DISCORD_TOKEN, DISCORD_CLIENT_ID } = process.env;
  if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) throw new Error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required.");
  const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(DISCORD_CLIENT_ID), { body });
  console.log(`Registered ${body.length} slash commands globally.`);
}
main().catch(error => { console.error(error); process.exit(1); });
