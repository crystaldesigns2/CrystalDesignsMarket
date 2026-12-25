const { Subscription, GuildConfig } = require("../models");
function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() < day) result.setDate(0);
  return result;
}
async function grantSubscription({ guildId, purchaserId, tier, durationMonths, provider, transactionId }) {
  const now = new Date();
  const current = await GuildConfig.findOne({ guildId });
  const currentExpiry = current?.plan?.expiresAt && current.plan.expiresAt > now ? current.plan.expiresAt : now;
  const lifetime = durationMonths === 0;
  const expiresAt = lifetime ? null : addMonths(currentExpiry, durationMonths);
  await Subscription.create({
    guildId, purchaserId, tier, durationMonths, lifetime, provider, transactionId,
    startsAt: now, expiresAt, status: "active"
  });
  await GuildConfig.updateOne({ guildId }, {
    $set: { "plan.tier": tier, "plan.expiresAt": expiresAt, "plan.lifetime": lifetime, "plan.source": provider }
  }, { upsert: true });
  return { tier, expiresAt, lifetime };
}
async function expireSubscriptions() {
  const now = new Date();
  const expired = await GuildConfig.find({
    "plan.lifetime": { $ne: true },
    "plan.tier": { $in: ["premium", "custom"] },
    "plan.expiresAt": { $lte: now }
  });
  for (const config of expired) {
    config.plan.tier = "free";
    config.plan.expiresAt = null;
    await config.save();
    await Subscription.updateMany({ guildId: config.guildId, status: "active", expiresAt: { $lte: now } }, { $set: { status: "expired" } });
  }
}
module.exports = { grantSubscription, expireSubscriptions };
