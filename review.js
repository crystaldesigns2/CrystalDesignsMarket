const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const mongoose = require("mongoose");
const { Order, Product, GuildConfig, Review, AnalyticsEvent } = require("./models");
const { audit } = require("./audit");

const command = new SlashCommandBuilder().setName("review").setDescription("Review a shirt you have actually purchased")
  .addStringOption(o => o.setName("order-id").setDescription("Order ID from your verified order receipt").setRequired(true))
  .addIntegerOption(o => o.setName("rating").setDescription("Your rating from 1 to 5 stars").setMinValue(1).setMaxValue(5).setRequired(true))
  .addStringOption(o => o.setName("comment").setDescription("Your review (10–1000 characters)").setMinLength(10).setMaxLength(1000).setRequired(true));

async function execute(i) {
  if (!i.guildId) return i.reply({ content: "Reviews can only be submitted inside a server.", ephemeral: true });
  const orderId = i.options.getString("order-id", true).trim();
  const rating = i.options.getInteger("rating", true);
  const comment = i.options.getString("comment", true).trim();
  if (!mongoose.isValidObjectId(orderId)) return i.reply({ content: "That order ID is invalid.", ephemeral: true });
  if (comment.length < 10 || comment.length > 1000) return i.reply({ content: "Reviews must be between 10 and 1,000 characters.", ephemeral: true });
  const order = await Order.findOne({ _id: orderId, guildId: i.guildId, discordUserId: i.user.id, status: { $in: ["verified", "delivered"] }, verifiedAt: { $ne: null } });
  if (!order) return i.reply({ content: "I couldn't find a verified purchase for your account. Pending, failed, refunded, or another user's orders cannot be reviewed.", ephemeral: true });
  const config = await GuildConfig.findOne({ guildId: i.guildId });
  const channelId = config?.channels?.reviews;
  if (!channelId) return i.reply({ content: "The reviews channel is not configured. A server manager must set it in /settings.", ephemeral: true });
  const channel = await i.guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.permissionsFor(i.guild.members.me)?.has(["ViewChannel", "SendMessages", "EmbedLinks"])) {
    return i.reply({ content: "The reviews channel is unavailable or I lack permission to post there.", ephemeral: true });
  }
  const product = await Product.findOne({ _id: order.productId, guildId: i.guildId });
  if (!product) return i.reply({ content: "The product linked to this order could not be found.", ephemeral: true });
  let reviewRecord;
  try {
    reviewRecord = await Review.create({ guildId: i.guildId, orderId: order._id, productId: product._id, discordUserId: i.user.id, rating, comment });
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Customer Review").setDescription(comment)
      .addFields(
        { name: "Product", value: product.name.slice(0, 256), inline: true },
        { name: "Rating", value: "⭐".repeat(rating) + " (" + rating + "/5)", inline: true },
        { name: "Verified buyer", value: "<@" + i.user.id + ">", inline: true }
      ).setFooter({ text: "Crystal Designs • Verified purchase" }).setTimestamp(reviewRecord.createdAt);
    if (product.imageUrl && /^https:\/\//i.test(product.imageUrl)) embed.setThumbnail(product.imageUrl);
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    await AnalyticsEvent.create({ guildId: i.guildId, event: "review_submitted", productId: product._id, orderId: order._id, userId: i.user.id }).catch(() => {});
    await audit(i.guildId, i.user.id, "review.submitted", reviewRecord.id, { productId: product.id, rating });
    return i.reply({ content: "Thank you! Your review has been posted in the reviews channel.", ephemeral: true });
  } catch (error) {
    if (error?.code === 11000) return i.reply({ content: "You've already reviewed this order. Each verified order can receive one review.", ephemeral: true });
    if (reviewRecord) await Review.deleteOne({ _id: reviewRecord._id, guildId: i.guildId }).catch(() => {});
    throw error;
  }
}
module.exports = { command, execute };
