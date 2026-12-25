const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require("discord.js");
const { Product, GuildConfig } = require("./models");
const { canManage } = require("./permissions");
const { audit } = require("./audit");
const { AnalyticsEvent } = require("./models");

const command = new SlashCommandBuilder().setName("store").setDescription("View and manage your Discord marketplace")
  .addSubcommand(s => s.setName("view").setDescription("View the product catalogue"))
  .addSubcommand(s => s.setName("publish").setDescription("Publish the storefront panel"))
  .addSubcommand(s => s.setName("product-create").setDescription("Create a product")
    .addStringOption(o => o.setName("name").setDescription("Product name").setRequired(true))
    .addStringOption(o => o.setName("description").setDescription("Product description").setRequired(true))
    .addNumberOption(o => o.setName("robux").setDescription("Robux price").setMinValue(0))
    .addNumberOption(o => o.setName("gbp").setDescription("Clearly Dev price in GBP").setMinValue(0))
    .addStringOption(o => o.setName("clearlydev-url").setDescription("Clearly Dev product URL"))
    .addStringOption(o => o.setName("gamepass-id").setDescription("Roblox Gamepass ID"))
  )
  .addSubcommand(s => s.setName("product-list").setDescription("List your products"))
  .addSubcommand(s => s.setName("product-delete").setDescription("Archive a product after confirmation"))
  .addSubcommand(s => s.setName("product-restore").setDescription("Restore an archived product")
    .addStringOption(o => o.setName("product-id").setDescription("Archived product ID").setRequired(true)));

async function execute(i) {
  const sub = i.options.getSubcommand();
  if (sub === "view" || sub === "product-list") {
    const products = await Product.find({ guildId: i.guildId, active: true }).limit(20);
    if (!products.length) return i.reply({ content: "No products have been published yet.", ephemeral: true });
    await AnalyticsEvent.insertMany(products.map(p => ({ guildId: i.guildId, event: "catalog_view", productId: p._id, userId: i.user.id })), { ordered: false }).catch(() => {});
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("Marketplace catalogue")
      .setDescription(products.map(p => `**${p.name}**\n${p.description}\n${p.channels.robux ? `🪙 ${p.robuxPrice ?? "Price unset"} Robux` : ""}${p.channels.clearlyDev ? ` • £${p.clearlyDevPrice ?? "Price unset"} on Clearly Dev` : ""}`).join("\n\n"));
    return i.reply({ embeds: [embed], ephemeral: true });
  }
  if (!(await canManage(i, "manager"))) return i.reply({ content: "You need a configured marketplace manager role or Administrator permission.", ephemeral: true });
  if (sub === "product-create") {
    const robux = i.options.getNumber("robux");
    const gbp = i.options.getNumber("gbp");
    const clearlyUrl = i.options.getString("clearlydev-url");
    const gamepassId = i.options.getString("gamepass-id");
    const product = await Product.create({
      guildId: i.guildId, name: i.options.getString("name"), description: i.options.getString("description"),
      robuxPrice: robux, clearlyDevPrice: gbp, clearlyDevUrl: clearlyUrl, gamepassId,
      channels: { robux: Boolean(robux && gamepassId), clearlyDev: Boolean(gbp && clearlyUrl) },
      createdBy: i.user.id
    });
    await audit(i.guildId, i.user.id, "product.created", product.id, { name: product.name });
    return i.reply({ content: `Created **${product.name}**. Payment buttons remain unavailable until trusted payment verification is configured.`, ephemeral: true });
  }
  if (sub === "product-delete") {
    const products = await Product.find({ guildId: i.guildId, active: true }).sort({ name: 1 }).limit(25);
    if (!products.length) return i.reply({ content: "There are no active products to archive.", ephemeral: true });
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`product-archive:select:${i.user.id}`)
      .setPlaceholder("Choose a product to archive")
      .addOptions(products.map(p => ({ label: p.name.slice(0, 100), description: `ID: ${p.id}`.slice(0, 100), value: p.id })));
    return i.reply({ content: "Select the product you want to archive. You will be asked to confirm before anything changes.", components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
  }
  if (sub === "product-restore") {
    const productId = i.options.getString("product-id", true);
    const product = await Product.findOneAndUpdate(
      { _id: productId, guildId: i.guildId, active: false },
      { $set: { active: true }, $unset: { archivedAt: 1, archivedBy: 1 } },
      { new: true }
    );
    if (!product) return i.reply({ content: "I couldn't find an archived product with that ID in this server.", ephemeral: true });
    await audit(i.guildId, i.user.id, "product.restored", product.id, { name: product.name });
    return i.reply({ content: `Restored **${product.name}** to the store catalogue.`, ephemeral: true });
  }
  if (sub === "publish") {
    const config = await GuildConfig.findOne({ guildId: i.guildId });
    const products = await Product.find({ guildId: i.guildId, active: true }).limit(10);
    const embed = new EmbedBuilder().setColor(0x279BFF).setTitle(config?.storeName || "Crystal Designs Marketplace")
      .setDescription(config?.storeDescription || "Browse our digital products.")
      .addFields({ name: "Available products", value: products.length ? products.map(p => `• ${p.name}`).join("\n") : "No products yet." });
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("store:refresh").setLabel("Refresh catalogue").setStyle(ButtonStyle.Primary));
    await i.channel.send({ embeds: [embed], components: [row] });
    await audit(i.guildId, i.user.id, "store.published");
    return i.reply({ content: "Storefront panel published in this channel.", ephemeral: true });
  }
}

async function handleComponent(i) {
  if (i.isStringSelectMenu() && i.customId.startsWith("product-archive:select:")) {
    const actorId = i.customId.split(":")[2];
    if (i.user.id !== actorId) {
      await i.reply({ content: "Only the staff member who started this action can select a product.", ephemeral: true });
      return true;
    }
    if (!(await canManage(i, "manager"))) {
      await i.reply({ content: "You no longer have permission to manage products.", ephemeral: true });
      return true;
    }
    const productId = i.values[0];
    const product = await Product.findOne({ _id: productId, guildId: i.guildId, active: true });
    if (!product) {
      await i.update({ content: "That product is no longer active or could not be found.", components: [] });
      return true;
    }
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`product-archive:confirm:${product.id}:${i.user.id}`).setLabel("Archive product").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`product-archive:cancel:${product.id}:${i.user.id}`).setLabel("Cancel").setStyle(ButtonStyle.Secondary)
    );
    await i.update({ content: `**Confirm product archive**\nProduct: **${product.name}**\nID: \`${product.id}\`\n\nIt will disappear from the store, but purchase records and customer entitlements will be preserved. You can restore it later with \`/store product-restore product-id:\${product.id}\`.`, components: [row] });
    return true;
  }
  if (!i.isButton() || !i.customId.startsWith("product-archive:")) return false;
  const [, action, productId, actorId] = i.customId.split(":");
  if (i.user.id !== actorId) {
    await i.reply({ content: "Only the staff member who started this action can confirm it.", ephemeral: true });
    return true;
  }
  if (!(await canManage(i, "manager"))) {
    await i.reply({ content: "You no longer have permission to manage products.", ephemeral: true });
    return true;
  }
  if (action === "cancel") {
    await i.update({ content: "Product archive cancelled.", components: [] });
    return true;
  }
  if (action !== "confirm") return false;
  const product = await Product.findOneAndUpdate(
    { _id: productId, guildId: i.guildId, active: true },
    { $set: { active: false, archivedAt: new Date(), archivedBy: i.user.id } },
    { new: true }
  );
  if (!product) {
    await i.update({ content: "This product was already archived or could not be found.", components: [] });
    return true;
  }
  await audit(i.guildId, i.user.id, "product.archived", product.id, { name: product.name });
  await i.update({ content: `Archived **${product.name}**. Existing purchase records and customer entitlements were left untouched. Use \`/store product-restore product-id:${product.id}\` to restore it.`, components: [] });
  return true;
}

module.exports = { command, execute, handleComponent };
