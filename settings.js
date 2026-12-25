const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require("discord.js");
const { GuildConfig } = require("./models");
const { isGlobalOwner } = require("./permissions");

const command = new SlashCommandBuilder().setName("settings").setDescription("View or configure marketplace settings")
  .addChannelOption(o => o.setName("reviews-channel").setDescription("Channel where verified buyer reviews are posted").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement));

async function execute(i) {
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild) && !(await isGlobalOwner(i.user.id))) {
    return i.reply({ content: "You need Manage Server permission to change marketplace settings.", ephemeral: true });
  }
  const config = await GuildConfig.findOne({ guildId: i.guildId });
  if (!config) return i.reply({ content: "Run /setup first.", ephemeral: true });
  const reviewChannel = i.options.getChannel("reviews-channel");
  if (reviewChannel) {
    if (!reviewChannel.isTextBased() || !reviewChannel.permissionsFor(i.guild.members.me)?.has(["ViewChannel", "SendMessages", "EmbedLinks"])) {
      return i.reply({ content: "I need View Channel, Send Messages and Embed Links permissions in that channel.", ephemeral: true });
    }
    config.channels = config.channels || {};
    config.channels.reviews = reviewChannel.id;
    await config.save();
    return i.reply({ content: "Verified buyer reviews will now be posted in " + reviewChannel.toString() + ".", ephemeral: true });
  }
  const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Marketplace settings")
    .addFields(
      { name: "Store", value: config.storeName || "Not set", inline: true },
      { name: "Plan", value: config.plan?.tier || "free", inline: true },
      { name: "Setup", value: config.setupComplete ? "Complete" : "Incomplete", inline: true },
      { name: "Reviews channel", value: config.channels?.reviews ? "<#" + config.channels.reviews + ">" : "Not configured", inline: true },
      { name: "Robux", value: config.payments?.robuxEnabled ? "Enabled (verification pending)" : "Disabled", inline: true },
      { name: "Clearly Dev", value: config.payments?.clearlyDevEnabled ? "Enabled (verification pending)" : "Disabled", inline: true },
      { name: "Branding", value: config.branding?.mode || "crystal", inline: true }
    ).setFooter({ text: "Use /settings reviews-channel:#channel to configure buyer reviews." });
  return i.reply({ embeds: [embed], ephemeral: true });
}
module.exports = { command, execute };
