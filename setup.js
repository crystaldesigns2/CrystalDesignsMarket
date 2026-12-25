const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ChannelSelectMenuBuilder, RoleSelectMenuBuilder, ModalBuilder, TextInputBuilder,
  TextInputStyle, PermissionFlagsBits
} = require("discord.js");
const { GuildConfig, SetupSession } = require("../models");
const { audit } = require("../audit");

const steps = ["welcome", "store", "channels", "roles", "branding", "payments", "finish"];
const command = new SlashCommandBuilder()
  .setName("setup").setDescription("Configure your Crystal Designs marketplace")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

function panel(step, draft = {}) {
  const descriptions = {
    welcome: "This wizard configures your server's independent marketplace. Your progress is saved as you go.",
    store: "Set the name and description customers will see in your Discord store.",
    channels: "Choose where storefront announcements and audit records should be posted.",
    roles: "Choose the staff roles used by marketplace management.",
    branding: "Choose Crystal Designs branding or your own Custom-plan identity.",
    payments: "Enable the payment methods you intend to configure. Verification stays disabled until provider credentials and official verification are configured.",
    finish: "Review your setup. You can run /setup again to change these settings."
  };
  const embed = new EmbedBuilder().setColor(0x279BFF).setTitle("CRYSTAL DESIGNS • SETUP")
    .setDescription(descriptions[step] || descriptions.welcome)
    .addFields({ name: "Step", value: `${steps.indexOf(step) + 1} / ${steps.length}`, inline: true },
      { name: "Store", value: draft.storeName || "Not configured", inline: true });
  const row = new ActionRowBuilder();
  if (step === "welcome") row.addComponents(new ButtonBuilder().setCustomId("setup:store").setLabel("Begin setup").setStyle(ButtonStyle.Primary));
  if (step === "store") row.addComponents(new ButtonBuilder().setCustomId("setup:storemodal").setLabel("Set store details").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("setup:channels").setLabel("Next").setStyle(ButtonStyle.Secondary));
  if (step === "channels") row.addComponents(new ButtonBuilder().setCustomId("setup:channelselect").setLabel("Select channels").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("setup:roles").setLabel("Next").setStyle(ButtonStyle.Secondary));
  if (step === "roles") row.addComponents(new ButtonBuilder().setCustomId("setup:roleselect").setLabel("Select staff role").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("setup:branding").setLabel("Next").setStyle(ButtonStyle.Secondary));
  if (step === "branding") row.addComponents(new ButtonBuilder().setCustomId("setup:brandingmodal").setLabel("Configure branding").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("setup:payments").setLabel("Next").setStyle(ButtonStyle.Secondary));
  if (step === "payments") row.addComponents(new ButtonBuilder().setCustomId("setup:paymentsmodal").setLabel("Payment settings").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("setup:finish").setLabel("Finish setup").setStyle(ButtonStyle.Success));
  if (step === "finish") row.addComponents(new ButtonBuilder().setCustomId("setup:complete").setLabel("Complete setup").setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId("setup:store").setLabel("Review settings").setStyle(ButtonStyle.Secondary));
  return { embeds: [embed], components: [row], ephemeral: true };
}

async function execute(interaction) {
  if (!interaction.guildId) return interaction.reply({ content: "Run this command inside a server.", ephemeral: true });
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) && interaction.user.id !== process.env.BOT_OWNER_ID) {
    return interaction.reply({ content: "You need Manage Server permission to run setup.", ephemeral: true });
  }
  const session = await SetupSession.findOneAndUpdate(
    { guildId: interaction.guildId }, { $setOnInsert: { guildId: interaction.guildId, actorId: interaction.user.id, step: "welcome", draft: {} } },
    { upsert: true, new: true }
  );
  return interaction.reply(panel(session.step, session.draft || {}));
}

async function handle(interaction) {
  if (!interaction.customId?.startsWith("setup:")) return false;
  const [, action] = interaction.customId.split(":");
  const session = await SetupSession.findOne({ guildId: interaction.guildId });
  if (!session || session.actorId !== interaction.user.id) {
    await interaction.reply({ content: "Only the person who started this setup session can change it. Run /setup to start your own.", ephemeral: true });
    return true;
  }
  const go = async (step) => {
    session.step = step; await session.save();
    await interaction.update(panel(step, session.draft || {}));
  };
  if (["store", "channels", "roles", "branding", "payments", "finish"].includes(action)) { await go(action); return true; }
  if (action === "storemodal") {
    const modal = new ModalBuilder().setCustomId("setupmodal:store").setTitle("Store details");
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("name").setLabel("Store name").setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true).setValue(session.draft?.storeName || "Crystal Designs Marketplace")),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("description").setLabel("Store description").setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(false).setValue(session.draft?.storeDescription || "Digital products, delivered through Discord."))
    );
    await interaction.showModal(modal); return true;
  }
  if (action === "brandingmodal") {
    const modal = new ModalBuilder().setCustomId("setupmodal:branding").setTitle("Branding");
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("mode").setLabel("Branding mode: crystal or custom").setStyle(TextInputStyle.Short).setRequired(true).setValue(session.draft?.brandingMode || "crystal")),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("colour").setLabel("Hex colour, e.g. #279BFF").setStyle(TextInputStyle.Short).setRequired(true).setValue(session.draft?.colour || "#279BFF"))
    );
    await interaction.showModal(modal); return true;
  }
  if (action === "paymentsmodal") {
    const modal = new ModalBuilder().setCustomId("setupmodal:payments").setTitle("Payment methods");
    modal.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("robux").setLabel("Robux enabled? yes/no").setStyle(TextInputStyle.Short).setRequired(true).setValue("no")),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("clearlydev").setLabel("Clearly Dev enabled? yes/no").setStyle(TextInputStyle.Short).setRequired(true).setValue("no"))
    );
    await interaction.showModal(modal); return true;
  }
  if (action === "channelselect") {
    const row = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId("setupselect:channels").setPlaceholder("Select channels").setMinValues(1).setMaxValues(5));
    await interaction.reply({ content: "Select channels for your marketplace. You can map the selected channels later in /settings.", components: [row], ephemeral: true }); return true;
  }
  if (action === "roleselect") {
    const row = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId("setupselect:roles").setPlaceholder("Select staff roles").setMinValues(1).setMaxValues(5));
    await interaction.reply({ content: "Select staff roles. The first selected role is saved as the manager role; refine individual roles in /settings.", components: [row], ephemeral: true }); return true;
  }
  if (action === "complete") {
    await GuildConfig.findOneAndUpdate({ guildId: interaction.guildId }, {
      $set: {
        guildId: interaction.guildId, ownerId: interaction.guild.ownerId,
        setupComplete: true, setupStep: "complete",
        storeName: session.draft?.storeName || "Crystal Designs Marketplace",
        storeDescription: session.draft?.storeDescription || "Digital products, delivered through Discord.",
        "branding.mode": session.draft?.brandingMode === "custom" ? "custom" : "crystal",
        "branding.colour": /^#[0-9A-Fa-f]{6}$/.test(session.draft?.colour || "") ? session.draft.colour : "#279BFF",
        "payments.robuxEnabled": Boolean(session.draft?.robuxEnabled),
        "payments.clearlyDevEnabled": Boolean(session.draft?.clearlyDevEnabled)
      }
    }, { upsert: true });
    await audit(interaction.guildId, interaction.user.id, "setup.completed");
    await session.deleteOne();
    await interaction.update({ embeds: [new EmbedBuilder().setColor(0x22C55E).setTitle("Setup complete").setDescription("Your server configuration has been saved. Payment verification still needs official provider integration before any purchases can be fulfilled.")], components: [], ephemeral: true });
    return true;
  }
  return false;
}

async function handleModal(interaction) {
  if (!interaction.customId?.startsWith("setupmodal:")) return false;
  const session = await SetupSession.findOne({ guildId: interaction.guildId });
  if (!session || session.actorId !== interaction.user.id) {
    await interaction.reply({ content: "Setup session not found. Run /setup again.", ephemeral: true }); return true;
  }
  session.draft = session.draft || {};
  const type = interaction.customId.split(":")[1];
  if (type === "store") {
    session.draft.storeName = interaction.fields.getTextInputValue("name").trim();
    session.draft.storeDescription = interaction.fields.getTextInputValue("description").trim();
    session.step = "channels";
  } else if (type === "branding") {
    session.draft.brandingMode = interaction.fields.getTextInputValue("mode").trim().toLowerCase();
    session.draft.colour = interaction.fields.getTextInputValue("colour").trim();
    session.step = "payments";
  } else if (type === "payments") {
    session.draft.robuxEnabled = interaction.fields.getTextInputValue("robux").trim().toLowerCase() === "yes";
    session.draft.clearlyDevEnabled = interaction.fields.getTextInputValue("clearlydev").trim().toLowerCase() === "yes";
    session.step = "finish";
  }
  await session.save();
  await interaction.reply(panel(session.step, session.draft));
  return true;
}

async function handleSelect(interaction) {
  if (!interaction.customId?.startsWith("setupselect:")) return false;
  const session = await SetupSession.findOne({ guildId: interaction.guildId });
  if (!session || session.actorId !== interaction.user.id) {
    await interaction.reply({ content: "Setup session not found. Run /setup again.", ephemeral: true }); return true;
  }
  session.draft = session.draft || {};
  const type = interaction.customId.split(":")[1];
  if (type === "channels") session.draft.selectedChannels = interaction.values;
  if (type === "roles") session.draft.selectedRoles = interaction.values;
  await session.save();
  await interaction.reply({ content: "Selection saved to your setup draft. Continue using the setup panel.", ephemeral: true });
  return true;
}
module.exports = { command, execute, handle, handleModal, handleSelect };
