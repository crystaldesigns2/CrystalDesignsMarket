require("dotenv").config();
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const {
  Client, GatewayIntentBits, Events, SlashCommandBuilder, PermissionFlagsBits, ChannelType,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");

const required = ["DISCORD_TOKEN", "DISCORD_CLIENT_ID", "MONGODB_URI", "BOT_OWNER_ID"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);

const { Schema } = mongoose;
const Product = mongoose.models.Product || mongoose.model("Product", new Schema({
  guildId: { type: String, required: true, index: true },
  name: { type: String, required: true, maxlength: 100 },
  description: { type: String, default: "", maxlength: 1000 },
  classicShirtAssetId: { type: String, required: true },
  imageUrl: { type: String, default: "" },
  robuxPrice: { type: Number, required: true, min: 1 },
  active: { type: Boolean, default: true },
  createdBy: String
}, { timestamps: true }));

const Order = mongoose.models.Order || mongoose.model("Order", new Schema({
  guildId: { type: String, required: true, index: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  discordUserId: { type: String, required: true, index: true },
  provider: { type: String, enum: ["roblox"], default: "roblox" },
  providerTransactionId: String,
  amount: Number,
  currency: { type: String, default: "Robux" },
  status: { type: String, enum: ["pending", "verified", "delivered", "failed", "refunded"], default: "pending" },
  verifiedAt: Date,
  deliveredAt: Date
}, { timestamps: true }));

const RedeemCode = mongoose.models.RedeemCode || mongoose.model("RedeemCode", new Schema({
  codeHash: { type: String, required: true, unique: true },
  guildId: { type: String, required: true, index: true },
  discordUserId: { type: String, required: true, index: true },
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  redeemedAt: Date
}, { timestamps: true }));

const LicenseKey = mongoose.models.LicenseKey || mongoose.model("LicenseKey", new Schema({
  guildId: { type: String, required: true, index: true },
  discordUserId: { type: String, required: true, index: true },
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
  key: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now }
}));

const Review = mongoose.models.Review || mongoose.model("Review", new Schema({
  guildId: { type: String, required: true, index: true }, productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true }, discordUserId: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 }, comment: { type: String, required: true, maxlength: 1000 },
  status: { type: String, enum: ["published", "hidden"], default: "published" }, channelId: String, messageId: String
}, { timestamps: true }));
Review.schema.index({ guildId: 1, productId: 1, discordUserId: 1 }, { unique: true });
const AnalyticsEvent = mongoose.models.AnalyticsEvent || mongoose.model("AnalyticsEvent", new Schema({
  guildId: { type: String, required: true, index: true },
  event: { type: String, enum: ["shop_view", "purchase_started", "review_submitted", "forum_published", "order_delivered"], required: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product" }, orderId: { type: Schema.Types.ObjectId, ref: "Order" }, userId: String,
  metadata: { type: Schema.Types.Mixed, default: {} }
}, { timestamps: true }));
AnalyticsEvent.schema.index({ guildId: 1, event: 1, createdAt: -1 });
const RedeemAttempt = mongoose.models.RedeemAttempt || mongoose.model("RedeemAttempt", new Schema({
  guildId: { type: String, required: true }, discordUserId: { type: String, required: true }
}, { timestamps: true }));
RedeemAttempt.schema.index({ createdAt: 1 }, { expireAfterSeconds: 900 });
const GuildConfig = mongoose.models.GuildConfig || mongoose.model("GuildConfig", new Schema({
  guildId: { type: String, required: true, unique: true, index: true },
  storeName: String,
  channels: { reviews: String, audit: String, storefront: String },
  plan: {
    tier: { type: String, enum: ["free", "premium", "custom"], default: "free" },
    expiresAt: Date,
    lifetime: { type: Boolean, default: false },
    source: String
  }
}, { timestamps: true }));

const commands = [
  new SlashCommandBuilder().setName("product").setDescription("Manage classic Roblox shirt products")
    .addSubcommand(s => s.setName("create").setDescription("Add a classic shirt to your catalogue")
      .addStringOption(o => o.setName("name").setDescription("Product name").setRequired(true).setMaxLength(100))
      .addStringOption(o => o.setName("description").setDescription("Short description").setRequired(true).setMaxLength(1000))
      .addStringOption(o => o.setName("shirt-asset-id").setDescription("Numeric Roblox classic shirt asset ID").setRequired(true))
      .addIntegerOption(o => o.setName("robux-price").setDescription("Price in Robux").setRequired(true).setMinValue(1))
      .addStringOption(o => o.setName("image-url").setDescription("Optional HTTPS shirt image URL"))),
  new SlashCommandBuilder().setName("shop").setDescription("Browse the classic shirt catalogue"),
  new SlashCommandBuilder().setName("forum-publish").setDescription("Publish one shirt as a forum catalogue post")
    .addStringOption(o => o.setName("product-id").setDescription("Product ID from /shop").setRequired(true))
    .addChannelOption(o => o.setName("forum").setDescription("Forum channel for the shirt post").addChannelTypes(ChannelType.GuildForum).setRequired(true)),
  new SlashCommandBuilder().setName("settings").setDescription("Configure marketplace settings")
    .addChannelOption(o => o.setName("reviews-channel").setDescription("Channel for verified buyer reviews").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
  new SlashCommandBuilder().setName("review").setDescription("Review a shirt you purchased")
    .addStringOption(o => o.setName("product-id").setDescription("Product ID from /shop").setRequired(true))
    .addIntegerOption(o => o.setName("rating").setDescription("Rating from 1 to 5").setMinValue(1).setMaxValue(5).setRequired(true))
    .addStringOption(o => o.setName("comment").setDescription("Review text (10–1000 characters)").setMinLength(10).setMaxLength(1000).setRequired(true)),
  new SlashCommandBuilder().setName("analytics").setDescription("View marketplace analytics")
    .addSubcommand(s => s.setName("overview").setDescription("Server marketplace overview"))
    .addSubcommand(s => s.setName("product").setDescription("Analytics for one shirt")
      .addStringOption(o => o.setName("product-id").setDescription("Product ID").setRequired(true))),
  new SlashCommandBuilder().setName("purchase").setDescription("Start a classic shirt purchase")
    .addStringOption(o => o.setName("product-id").setDescription("Product ID shown by /shop").setRequired(true)),
  new SlashCommandBuilder().setName("redeem").setDescription("Redeem a one-time delivery code")
    .addStringOption(o => o.setName("code").setDescription("Temporary code sent to you by DM").setRequired(true)),
  new SlashCommandBuilder().setName("owner").setDescription("Global bot owner controls")
    .addSubcommandGroup(g => g.setName("premium").setDescription("Manage server premium access")
      .addSubcommand(s => s.setName("activate").setDescription("Grant premium to a Discord server")
        .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true))
        .addIntegerOption(o => o.setName("days").setDescription("Duration in days; omit for lifetime").setMinValue(1).setMaxValue(3650)))
      .addSubcommand(s => s.setName("deactivate").setDescription("Revoke premium from a Discord server")
        .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true)))
      .addSubcommand(s => s.setName("status").setDescription("Check a server's premium status")
        .addStringOption(o => o.setName("guild-id").setDescription("Discord server ID").setRequired(true))))
].map(command => command.setDMPermission(false));

function isOwner(userId) {
  return Boolean(process.env.BOT_OWNER_ID && userId === process.env.BOT_OWNER_ID);
}
function isStaff(interaction) {
  return isOwner(interaction.user.id) || interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
}
function hashCode(code) {
  return crypto.createHash("sha256").update(code).digest("hex");
}
async function track(guildId, event, details = {}) {
  try { await AnalyticsEvent.create({ guildId, event, ...details }); }
  catch (error) { console.error("[analytics] event write failed:", error.message); }
}
function isHttpsUrl(value) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

// This function is deliberately called only by a future trusted transaction verifier.
// Do not call it based on shirt ownership, screenshots, or user-submitted transaction IDs.
async function issueCodeForVerifiedOrder(order) {
  if (!order || order.status !== "verified" || !order.verifiedAt) {
    throw new Error("A trusted, verified order is required before issuing a code.");
  }
  const rawCode = crypto.randomBytes(24).toString("hex").toUpperCase();
  await RedeemCode.create({
    codeHash: hashCode(rawCode), guildId: order.guildId,
    discordUserId: order.discordUserId, orderId: order._id,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  });
  try {
    const user = await client.users.fetch(order.discordUserId);
    await user.send({ content: `Your purchase has been verified. Your one-time redemption code is: **${rawCode}**. It expires in 10 minutes. Use /redeem in the server where you purchased.`, allowedMentions: { parse: [] } });
  } catch (error) {
    await RedeemCode.deleteOne({ orderId: order._id }).catch(() => {});
    throw new Error("Verified order could not be delivered by DM; no redemption code remains active.");
  }
}

async function execute(interaction) {
  if (interaction.commandName === "product") {
    if (!isStaff(interaction)) return interaction.reply({ content: "You need Manage Server permission to add products.", ephemeral: true });
    const assetId = interaction.options.getString("shirt-asset-id", true).trim();
    if (!/^\\d{5,20}$/.test(assetId)) return interaction.reply({ content: "The shirt asset ID must be numeric.", ephemeral: true });
    const imageUrl = interaction.options.getString("image-url");
    if (imageUrl && !isHttpsUrl(imageUrl)) return interaction.reply({ content: "Image URLs must use HTTPS.", ephemeral: true });
    const product = await Product.create({
      guildId: interaction.guildId, name: interaction.options.getString("name", true).trim(),
      description: interaction.options.getString("description", true).trim(), classicShirtAssetId: assetId,
      imageUrl: imageUrl || "", robuxPrice: interaction.options.getInteger("robux-price", true), createdBy: interaction.user.id
    });
    return interaction.reply({ content: `Added **${product.name}**. Product ID: \`${product.id}\`\nRoblox item: https://www.roblox.com/catalog/${assetId}/\n\nPurchase verification is currently disabled until a trusted Roblox transaction source is connected.`, ephemeral: true });
  }

  if (interaction.commandName === "shop") {
    const products = await Product.find({ guildId: interaction.guildId, active: true }).sort({ createdAt: -1 }).limit(20);
    if (!products.length) return interaction.reply({ content: "There are no shirts listed yet. Staff can add one with /product create.", ephemeral: true });
    await track(interaction.guildId, "shop_view", { userId: interaction.user.id });
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Crystal Designs • Shirt Shop")
      .setDescription(products.map(p => `**${p.name}** — ${p.robuxPrice.toLocaleString()} Robux\n${p.description}\n[View classic shirt](https://www.roblox.com/catalog/${p.classicShirtAssetId}/)\nProduct ID: \`${p.id}\``).join("\n\n"))
      .setFooter({ text: "Roblox checkout • Robux only" });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  if (interaction.commandName === "forum-publish") {
    if (!isStaff(interaction)) return interaction.reply({ content: "You need Manage Server permission to publish catalogue posts.", ephemeral: true });
    const productId = interaction.options.getString("product-id", true).trim();
    if (!mongoose.isValidObjectId(productId)) return interaction.reply({ content: "That product ID is invalid.", ephemeral: true });
    const product = await Product.findOne({ _id: productId, guildId: interaction.guildId, active: true });
    if (!product) return interaction.reply({ content: "Active shirt not found in this server.", ephemeral: true });
    const forum = interaction.options.getChannel("forum", true);
    const me = await interaction.guild.members.fetchMe();
    if (!forum.isThreadOnly() || !forum.permissionsFor(me)?.has(["ViewChannel", "SendMessages", "SendMessagesInThreads", "EmbedLinks"])) return interaction.reply({ content: "I need View Channel, Send Messages, Send Messages in Threads and Embed Links permissions in that forum.", ephemeral: true });
    const url = "https://www.roblox.com/catalog/" + product.classicShirtAssetId + "/";
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle(product.name).setDescription(product.description || "Classic Roblox avatar shirt.")
      .addFields({ name: "Price", value: product.robuxPrice.toLocaleString() + " Robux", inline: true }, { name: "Type", value: "Classic Shirt", inline: true })
      .setURL(url).setFooter({ text: "Crystal Designs • Roblox checkout" });
    if (product.imageUrl && isHttpsUrl(product.imageUrl)) embed.setImage(product.imageUrl);
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel("Buy Shirt").setStyle(ButtonStyle.Link).setURL(url));
    const thread = await forum.threads.create({ name: product.name.slice(0, 100), message: { embeds: [embed], components: [row], allowedMentions: { parse: [] } }, reason: "Crystal Designs shirt catalogue publication" });
    await track(interaction.guildId, "forum_published", { productId: product._id, userId: interaction.user.id, metadata: { threadId: thread.id } });
    return interaction.reply({ content: "Published " + product.name + " in " + thread.toString() + ".", ephemeral: true });
  }

  if (interaction.commandName === "settings") {
    if (!isStaff(interaction)) return interaction.reply({ content: "You need Manage Server permission to configure marketplace settings.", ephemeral: true });
    const channel = interaction.options.getChannel("reviews-channel");
    if (!channel) return interaction.reply({ content: "Choose a reviews channel with /settings reviews-channel:#channel.", ephemeral: true });
    const me = await interaction.guild.members.fetchMe();
    if (!channel.permissionsFor(me)?.has(["ViewChannel", "SendMessages", "EmbedLinks"])) return interaction.reply({ content: "I need View Channel, Send Messages and Embed Links permissions in that channel.", ephemeral: true });
    await GuildConfig.findOneAndUpdate({ guildId: interaction.guildId }, { $set: { guildId: interaction.guildId, "channels.reviews": channel.id } }, { upsert: true, setDefaultsOnInsert: true });
    return interaction.reply({ content: "Buyer reviews will be posted in " + channel.toString() + ".", ephemeral: true });
  }

  if (interaction.commandName === "review") {
    const productId = interaction.options.getString("product-id", true).trim();
    const rating = interaction.options.getInteger("rating", true);
    const comment = interaction.options.getString("comment", true).trim();
    if (!mongoose.isValidObjectId(productId) || comment.length < 10 || comment.length > 1000) return interaction.reply({ content: "Please provide a valid product ID and a 10–1,000 character review.", ephemeral: true });
    const product = await Product.findOne({ _id: productId, guildId: interaction.guildId, active: true });
    if (!product) return interaction.reply({ content: "Active shirt not found in this server.", ephemeral: true });
    const order = await Order.findOne({ guildId: interaction.guildId, productId: product._id, discordUserId: interaction.user.id, status: { $in: ["verified", "delivered"] }, verifiedAt: { $ne: null } }).sort({ verifiedAt: -1 });
    if (!order) return interaction.reply({ content: "Reviews are limited to buyers with a verified purchase for this shirt. Roblox ownership alone is not accepted as proof.", ephemeral: true });
    const config = await GuildConfig.findOne({ guildId: interaction.guildId });
    const channel = config?.channels?.reviews ? await interaction.guild.channels.fetch(config.channels.reviews).catch(() => null) : null;
    const me = await interaction.guild.members.fetchMe();
    if (!channel?.isTextBased() || !channel.permissionsFor(me)?.has(["ViewChannel", "SendMessages", "EmbedLinks"])) return interaction.reply({ content: "The reviews channel is not configured or I cannot post there. Ask a server manager to run /settings.", ephemeral: true });
    let review;
    try {
      review = await Review.create({ guildId: interaction.guildId, productId: product._id, orderId: order._id, discordUserId: interaction.user.id, rating, comment });
      const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Verified Buyer Review").setDescription(comment)
        .addFields({ name: "Shirt", value: product.name.slice(0, 256), inline: true }, { name: "Rating", value: "⭐".repeat(rating) + " (" + rating + "/5)", inline: true }, { name: "Buyer", value: "<@" + interaction.user.id + ">", inline: true })
        .setFooter({ text: "Crystal Designs • Verified purchase" }).setTimestamp(review.createdAt);
      if (product.imageUrl && isHttpsUrl(product.imageUrl)) embed.setThumbnail(product.imageUrl);
      const posted = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      review.channelId = channel.id; review.messageId = posted.id; await review.save();
      await track(interaction.guildId, "review_submitted", { productId: product._id, orderId: order._id, userId: interaction.user.id });
      return interaction.reply({ content: "Thank you! Your verified review has been posted in " + channel.toString() + ".", ephemeral: true });
    } catch (error) {
      if (error?.code === 11000) return interaction.reply({ content: "You have already reviewed this shirt. One review per buyer per product is allowed.", ephemeral: true });
      if (review) await Review.deleteOne({ _id: review._id }).catch(() => {});
      throw error;
    }
  }

  if (interaction.commandName === "analytics") {
    if (!isStaff(interaction)) return interaction.reply({ content: "Analytics are restricted to server managers and administrators.", ephemeral: true });
    const sub = interaction.options.getSubcommand();
    const since = new Date(Date.now() - 30 * 86400000);
    if (sub === "product") {
      const id = interaction.options.getString("product-id", true).trim();
      if (!mongoose.isValidObjectId(id)) return interaction.reply({ content: "Invalid product ID.", ephemeral: true });
      const product = await Product.findOne({ _id: id, guildId: interaction.guildId });
      if (!product) return interaction.reply({ content: "Product not found in this server.", ephemeral: true });
      const [views, starts, verified, delivered, reviews, average] = await Promise.all([
        AnalyticsEvent.countDocuments({ guildId: interaction.guildId, productId: product._id, event: "shop_view" }),
        AnalyticsEvent.countDocuments({ guildId: interaction.guildId, productId: product._id, event: "purchase_started" }),
        Order.countDocuments({ guildId: interaction.guildId, productId: product._id, status: { $in: ["verified", "delivered"] } }),
        Order.countDocuments({ guildId: interaction.guildId, productId: product._id, status: "delivered" }),
        Review.countDocuments({ guildId: interaction.guildId, productId: product._id, status: "published" }),
        Review.aggregate([{ $match: { guildId: interaction.guildId, productId: product._id, status: "published" } }, { $group: { _id: null, avg: { $avg: "$rating" } } }])
      ]);
      const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Product analytics • " + product.name)
        .addFields({ name: "Shop views", value: String(views), inline: true }, { name: "Purchase starts", value: String(starts), inline: true }, { name: "Verified orders", value: String(verified), inline: true }, { name: "Delivered", value: String(delivered), inline: true }, { name: "Reviews", value: String(reviews), inline: true }, { name: "Average rating", value: reviews ? (average[0]?.avg || 0).toFixed(2) + "/5" : "No reviews", inline: true })
        .setFooter({ text: "Shop views are /shop requests; direct Roblox link clicks are not observable." });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
    const [products, active, views, starts, orders, verified, delivered, reviews, average, events30] = await Promise.all([
      Product.countDocuments({ guildId: interaction.guildId }), Product.countDocuments({ guildId: interaction.guildId, active: true }),
      AnalyticsEvent.countDocuments({ guildId: interaction.guildId, event: "shop_view" }), AnalyticsEvent.countDocuments({ guildId: interaction.guildId, event: "purchase_started" }),
      Order.countDocuments({ guildId: interaction.guildId }), Order.countDocuments({ guildId: interaction.guildId, status: { $in: ["verified", "delivered"] } }),
      Order.countDocuments({ guildId: interaction.guildId, status: "delivered" }), Review.countDocuments({ guildId: interaction.guildId, status: "published" }),
      Review.aggregate([{ $match: { guildId: interaction.guildId, status: "published" } }, { $group: { _id: null, avg: { $avg: "$rating" } } }]),
      AnalyticsEvent.countDocuments({ guildId: interaction.guildId, createdAt: { $gte: since } })
    ]);
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Crystal Designs • Marketplace analytics")
      .addFields({ name: "Products", value: active + " active / " + products + " total", inline: true }, { name: "Shop views", value: String(views), inline: true }, { name: "Purchase starts", value: String(starts), inline: true }, { name: "Orders recorded", value: String(orders), inline: true }, { name: "Verified orders", value: String(verified), inline: true }, { name: "Delivered", value: String(delivered), inline: true }, { name: "Reviews", value: String(reviews), inline: true }, { name: "Average rating", value: reviews ? (average[0]?.avg || 0).toFixed(2) + "/5" : "No reviews", inline: true }, { name: "Events (30 days)", value: String(events30), inline: true })
      .setFooter({ text: "Roblox purchases and external link clicks are not counted unless independently verified." });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  if (interaction.commandName === "purchase") {
    const id = interaction.options.getString("product-id", true);
    const product = await Product.findOne({ _id: id, guildId: interaction.guildId, active: true });
    if (!product) return interaction.reply({ content: "That product ID was not found in this server's shop.", ephemeral: true });
    const order = await Order.create({
      guildId: interaction.guildId, productId: product._id,
      discordUserId: interaction.user.id, amount: product.robuxPrice, currency: "Robux",
      provider: "roblox", status: "pending"
    });
    await track(interaction.guildId, "purchase_started", { productId: product._id, orderId: order._id, userId: interaction.user.id });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel("Open classic shirt on Roblox").setStyle(ButtonStyle.Link)
        .setURL(`https://www.roblox.com/catalog/${product.classicShirtAssetId}/`)
    );
    return interaction.reply({
      content: `Purchase started for **${product.name}** (${product.robuxPrice.toLocaleString()} Robux).\nOrder reference: \`${order.id}\`\n\nComplete the purchase on Roblox using the button. **No key or redemption code will be issued yet:** Roblox classic-shirt ownership does not prove that this Discord order was paid. The bot will only deliver after trusted transaction verification is connected.`,
      components: [row], ephemeral: true
    });
  }

  if (interaction.commandName === "redeem") {
    const supplied = interaction.options.getString("code", true).trim().toUpperCase();
    if (!/^[A-F0-9]{48}$/.test(supplied)) return interaction.reply({ content: "That code is invalid, expired, or already used.", ephemeral: true });
    const attempts = await RedeemAttempt.countDocuments({ guildId: interaction.guildId, discordUserId: interaction.user.id, createdAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) } });
    if (attempts >= 8) return interaction.reply({ content: "Too many redemption attempts. Try again in 15 minutes.", ephemeral: true });
    await RedeemAttempt.create({ guildId: interaction.guildId, discordUserId: interaction.user.id });
    const codeHash = hashCode(supplied);
    const record = await RedeemCode.findOneAndUpdate({
      codeHash, guildId: interaction.guildId, discordUserId: interaction.user.id,
      redeemedAt: null, expiresAt: { $gt: new Date() }
    }, { $set: { redeemedAt: new Date() } }, { new: true });
    if (!record) return interaction.reply({ content: "That code is invalid, expired, already used, or belongs to another account/server.", ephemeral: true });
    const key = "CD-" + crypto.randomBytes(16).toString("hex").toUpperCase();
    const license = await LicenseKey.findOneAndUpdate({ orderId: record.orderId }, { $setOnInsert: { guildId: record.guildId, discordUserId: record.discordUserId, orderId: record.orderId, key } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    const delivered = await Order.findOneAndUpdate({ _id: record.orderId, guildId: record.guildId, discordUserId: record.discordUserId, status: "verified" }, { $set: { status: "delivered", deliveredAt: new Date() } }, { new: true });
    if (!delivered && !(await Order.exists({ _id: record.orderId, guildId: record.guildId, discordUserId: record.discordUserId, status: "delivered" }))) return interaction.reply({ content: "This order is no longer eligible for delivery. Contact server support.", ephemeral: true });
    await track(record.guildId, "order_delivered", { orderId: record.orderId, userId: interaction.user.id });
    return interaction.reply({ content: "Redemption successful. Your product key is:\n\n`" + license.key + "`\n\nKeep it private.", ephemeral: true });
  }

  if (interaction.commandName === "owner") {
    if (!isOwner(interaction.user.id)) return interaction.reply({ content: "This command is restricted to the global bot owner.", ephemeral: true });
    const guildId = interaction.options.getString("guild-id", true);
    const action = interaction.options.getSubcommand();
    if (action === "activate") {
      const days = interaction.options.getInteger("days");
      const expiresAt = days ? new Date(Date.now() + days * 86400000) : null;
      await GuildConfig.findOneAndUpdate({ guildId }, { $set: {
        "plan.tier": "premium", "plan.expiresAt": expiresAt,
        "plan.lifetime": !days, "plan.source": "owner"
      } }, { upsert: true, new: true, setDefaultsOnInsert: true });
      return interaction.reply({ content: `Premium activated for server \`${guildId}\` (${days ? `${days} days` : "lifetime"}).`, ephemeral: true });
    }
    if (action === "deactivate") {
      await GuildConfig.findOneAndUpdate({ guildId }, { $set: {
        "plan.tier": "free", "plan.expiresAt": null,
        "plan.lifetime": false, "plan.source": "owner-revoked"
      } }, { upsert: true, new: true, setDefaultsOnInsert: true });
      return interaction.reply({ content: `Premium revoked for server \`${guildId}\`.`, ephemeral: true });
    }
    const config = await GuildConfig.findOne({ guildId });
    const plan = config?.plan;
    return interaction.reply({ content: `Server \`${guildId}\`: **${plan?.tier || "free"}**\n${plan?.lifetime ? "Lifetime" : plan?.expiresAt ? `Expires ${plan.expiresAt.toISOString()}` : "No active expiry"}`, ephemeral: true });
  }
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once(Events.ClientReady, async ready => {
  await ready.application.commands.set(commands.map(c => c.toJSON()));
  console.log(`[bot] Ready as ${ready.user.tag}; registered ${commands.length} commands.`);
});
client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  try { await execute(interaction); }
  catch (error) {
    console.error("[command]", error);
    const payload = { content: "Something went wrong. Please try again later.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});
async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  console.log("[database] MongoDB connected");
  await client.login(process.env.DISCORD_TOKEN);
}
main().catch(error => { console.error("[startup] Fatal error:", error); process.exit(1); });
