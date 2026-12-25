const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { GuildConfig, Order, Subscription } = require("../models");
const { isGlobalOwner } = require("../permissions");
const command = new SlashCommandBuilder().setName("owner").setDescription("Global Crystal Designs owner controls")
  .addSubcommand(s => s.setName("overview").setDescription("View connected servers and platform totals"))
  .addSubcommand(s => s.setName("server").setDescription("View a server configuration")
    .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true)));
async function execute(i) {
  if (!(await isGlobalOwner(i.user.id))) return i.reply({ content: "This command is restricted to the global bot owner.", ephemeral: true });
  const sub = i.options.getSubcommand();
  if (sub === "overview") {
    const [servers, orders, subscriptions] = await Promise.all([GuildConfig.countDocuments(), Order.countDocuments(), Subscription.countDocuments()]);
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Crystal Designs • Global overview")
      .addFields({ name: "Configured servers", value: String(servers), inline: true }, { name: "Orders recorded", value: String(orders), inline: true }, { name: "Subscriptions recorded", value: String(subscriptions), inline: true });
    return i.reply({ embeds: [embed], ephemeral: true });
  }
  const id = i.options.getString("guild-id");
  const config = await GuildConfig.findOne({ guildId: id });
  if (!config) return i.reply({ content: "No configuration found for that server.", ephemeral: true });
  return i.reply({ content: `**${config.storeName}** (${id})\nPlan: ${config.plan?.tier || "free"}\nSetup complete: ${config.setupComplete ? "yes" : "no"}`, ephemeral: true });
}
module.exports = { command, execute };
