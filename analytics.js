const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const mongoose = require("mongoose");
const { Product, Order, Review, AnalyticsEvent } = require("./models");
const { canManage } = require("./permissions");

const command = new SlashCommandBuilder().setName("analytics").setDescription("View marketplace performance")
  .addSubcommand(s => s.setName("overview").setDescription("View this server's marketplace statistics"))
  .addSubcommand(s => s.setName("product").setDescription("View statistics for one product")
    .addStringOption(o => o.setName("product-id").setDescription("Product ID").setRequired(true)));

async function execute(i) {
  if (!(await canManage(i, "manager"))) return i.reply({ content: "You need the configured manager role or Administrator permission to view analytics.", ephemeral: true });
  const guildId = i.guildId;
  if (i.options.getSubcommand() === "product") {
    const id = i.options.getString("product-id", true);
    if (!mongoose.isValidObjectId(id)) return i.reply({ content: "That product ID is invalid.", ephemeral: true });
    const product = await Product.findOne({ _id: id, guildId });
    if (!product) return i.reply({ content: "Product not found in this server.", ephemeral: true });
    const [views, reviews, verifiedOrders, deliveredOrders, average] = await Promise.all([
      AnalyticsEvent.countDocuments({ guildId, productId: product._id, event: "catalog_view" }),
      Review.countDocuments({ guildId, productId: product._id, status: "published" }),
      Order.countDocuments({ guildId, productId: product._id, status: { $in: ["verified", "delivered"] } }),
      Order.countDocuments({ guildId, productId: product._id, status: "delivered" }),
      Review.aggregate([{ $match: { guildId, productId: product._id, status: "published" } }, { $group: { _id: null, average: { $avg: "$rating" } } }])
    ]);
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Analytics • " + product.name)
      .addFields(
        { name: "Catalogue views", value: String(views), inline: true },
        { name: "Verified orders", value: String(verifiedOrders), inline: true },
        { name: "Delivered", value: String(deliveredOrders), inline: true },
        { name: "Reviews", value: String(reviews), inline: true },
        { name: "Average rating", value: reviews ? (average[0]?.average || 0).toFixed(2) + "/5" : "No reviews", inline: true }
      ).setFooter({ text: "Views count bot catalogue requests, not unique impressions or Roblox link clicks." });
    return i.reply({ embeds: [embed], ephemeral: true });
  }
  const [products, activeProducts, totalOrders, verifiedOrders, deliveredOrders, reviews, avg, views, recent] = await Promise.all([
    Product.countDocuments({ guildId }), Product.countDocuments({ guildId, active: true }),
    Order.countDocuments({ guildId }), Order.countDocuments({ guildId, status: { $in: ["verified", "delivered"] } }),
    Order.countDocuments({ guildId, status: "delivered" }), Review.countDocuments({ guildId, status: "published" }),
    Review.aggregate([{ $match: { guildId, status: "published" } }, { $group: { _id: null, average: { $avg: "$rating" } } }]),
    AnalyticsEvent.countDocuments({ guildId, event: "catalog_view" }),
    AnalyticsEvent.countDocuments({ guildId, createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } })
  ]);
  const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Crystal Designs • Marketplace Analytics")
    .addFields(
      { name: "Active products", value: products + " total / " + activeProducts + " active", inline: true },
      { name: "Catalogue views", value: String(views), inline: true },
      { name: "Orders recorded", value: String(totalOrders), inline: true },
      { name: "Verified orders", value: String(verifiedOrders), inline: true },
      { name: "Delivered orders", value: String(deliveredOrders), inline: true },
      { name: "Customer reviews", value: String(reviews), inline: true },
      { name: "Average rating", value: reviews ? (avg[0]?.average || 0).toFixed(2) + "/5" : "No reviews", inline: true },
      { name: "Events (last 30 days)", value: String(recent), inline: true }
    ).setFooter({ text: "Only verified/delivered orders count as sales. Discord link-button clicks are not measurable." });
  return i.reply({ embeds: [embed], ephemeral: true });
}
module.exports = { command, execute };
