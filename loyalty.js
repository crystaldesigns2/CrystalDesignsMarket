const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { Customer } = require("../models");
const command = new SlashCommandBuilder().setName("points").setDescription("View your Crystal Designs loyalty points")
  .addUserOption(o => o.setName("customer").setDescription("Staff: view a customer's points"));
async function execute(i) {
  const target = i.options.getUser("customer") || i.user;
  const customer = await Customer.findOne({ guildId: i.guildId, discordUserId: target.id });
  const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Crystal Rewards")
    .setDescription(`**${target.username}** has **${customer?.points || 0} points** in this server.\n\nEarn 1 point per 1 Robux or £1 actually paid on a verified purchase.`);
  return i.reply({ embeds: [embed], ephemeral: true });
}
module.exports = { command, execute };
