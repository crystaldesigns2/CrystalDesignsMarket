const { PermissionFlagsBits } = require("discord.js");
const { GuildConfig } = require("./models");

async function isGlobalOwner(userId) {
  return Boolean(process.env.BOT_OWNER_ID && userId === process.env.BOT_OWNER_ID);
}
async function getGuildConfig(guildId) {
  return GuildConfig.findOne({ guildId });
}
async function canManage(interaction, minimum = "manager") {
  if (await isGlobalOwner(interaction.user.id)) return true;
  if (interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return true;
  const config = await getGuildConfig(interaction.guildId);
  if (!config) return false;
  const order = ["support", "developer", "manager", "administrator", "owner"];
  const allowed = order.indexOf(minimum);
  const roleIds = interaction.member?.roles?.cache;
  return order.slice(allowed).some((key) => {
    const id = config.roles?.[key];
    return id && roleIds?.has(id);
  });
}
module.exports = { isGlobalOwner, getGuildConfig, canManage };
