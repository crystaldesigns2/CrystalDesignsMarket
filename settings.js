const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const { GuildConfig } = require("../models");
const { isGlobalOwner } = require("../permissions");
const command = new SlashCommandBuilder().setName("settings").setDescription("View marketplace configuration");
async function execute(i) {
  const config = await GuildConfig.findOne({ guildId: i.guildId });
  if (!config) return i.reply({ content: "Run /setup first.", ephemeral: true });
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) && !(await isGlobalOwner(i.user.id))) {
    return i.reply({ content: "You need Manage Server permission.", ephemeral: true });
  }
  const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Marketplace settings")
    .addFields(
      { name: "Store", value: config.storeName || "Not set", inline: true },
      { name: "Plan", value: config.plan?.tier || "free", inline: true },
      { name: "Setup", value: config.setupComplete ? "Complete" : "Incomplete", inline: true },
      { name: "Robux", value: config.payments?.robuxEnabled ? "Enabled (verification pending)" : "Disabled", inline: true },
      { name: "Clearly Dev", value: config.payments?.clearlyDevEnabled ? "Enabled (verification pending)" : "Disabled", inline: true },
      { name: "Branding", value: config.branding?.mode || "crystal", inline: true }
    );
  return i.reply({ embeds: [embed], ephemeral: true });
}
module.exports = { command, execute };
