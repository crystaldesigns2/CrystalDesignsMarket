const mongoose = require("mongoose");
const { Schema } = mongoose;

const guildConfigSchema = new Schema({
  guildId: { type: String, required: true, unique: true, index: true },
  ownerId: String,
  setupComplete: { type: Boolean, default: false },
  setupStep: { type: String, default: "welcome" },
  storeName: { type: String, default: "Crystal Designs Marketplace" },
  storeDescription: { type: String, default: "Digital products, delivered through Discord." },
  channels: {
    storefront: String, announcements: String, reviews: String, audit: String, support: String
  },
  roles: { owner: String, administrator: String, manager: String, support: String, developer: String },
  branding: {
    mode: { type: String, enum: ["crystal", "custom"], default: "crystal" },
    botName: String, avatarUrl: String, colour: { type: String, default: "#279BFF" },
    footer: { type: String, default: "Crystal Designs" }
  },
  payments: {
    robuxEnabled: { type: Boolean, default: false },
    clearlyDevEnabled: { type: Boolean, default: false }
  },
  plan: {
    tier: { type: String, enum: ["free", "premium", "custom"], default: "free" },
    expiresAt: Date,
    lifetime: { type: Boolean, default: false },
    source: String
  },
  loyaltyEnabled: { type: Boolean, default: true }
}, { timestamps: true });

const productSchema = new Schema({
  guildId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, default: "" },
  category: { type: String, default: "General" },
  imageUrl: String,
  robuxPrice: Number,
  gamepassId: String,
  clearlyDevPrice: Number,
  clearlyDevUrl: String,
  channels: { robux: { type: Boolean, default: false }, clearlyDev: { type: Boolean, default: false } },
  deliveryType: { type: String, enum: ["attachment", "link", "both"], default: "link" },
  deliveryUrl: String,
  attachmentName: String,
  active: { type: Boolean, default: true },
  archivedAt: Date,
  archivedBy: String,
  createdBy: String
}, { timestamps: true });

const orderSchema = new Schema({
  guildId: { type: String, required: true, index: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  discordUserId: { type: String, required: true, index: true },
  provider: { type: String, enum: ["roblox", "clearlydev"], required: true },
  providerTransactionId: String,
  amount: Number,
  currency: String,
  status: { type: String, enum: ["pending", "verified", "delivered", "failed", "refunded"], default: "pending" },
  deliveredAt: Date,
  verifiedAt: Date
}, { timestamps: true });
orderSchema.index({ guildId: 1, provider: 1, providerTransactionId: 1 }, { unique: true, sparse: true });

const reviewSchema = new Schema({
  guildId: { type: String, required: true, index: true },
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  discordUserId: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, maxlength: 1000 },
  status: { type: String, enum: ["published", "hidden"], default: "published" }
}, { timestamps: true });
reviewSchema.index({ guildId: 1, orderId: 1 }, { unique: true });
reviewSchema.index({ guildId: 1, productId: 1, status: 1 });

const analyticsEventSchema = new Schema({
  guildId: { type: String, required: true, index: true },
  event: { type: String, enum: ["catalog_view", "review_submitted", "order_verified", "order_delivered"], required: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product" },
  orderId: { type: Schema.Types.ObjectId, ref: "Order" },
  userId: String,
  metadata: { type: Schema.Types.Mixed, default: {} }
}, { timestamps: true });
analyticsEventSchema.index({ guildId: 1, event: 1, createdAt: -1 });

const subscriptionSchema = new Schema({
  guildId: { type: String, required: true, index: true },
  purchaserId: { type: String, required: true },
  tier: { type: String, enum: ["premium", "custom"], required: true },
  durationMonths: { type: Number, enum: [1, 3, 12, 0], required: true },
  lifetime: { type: Boolean, default: false },
  provider: { type: String, enum: ["roblox", "clearlydev", "manual"], required: true },
  transactionId: String,
  startsAt: { type: Date, default: Date.now },
  expiresAt: Date,
  status: { type: String, enum: ["active", "expired", "revoked"], default: "active" }
}, { timestamps: true });

const customerSchema = new Schema({
  guildId: { type: String, required: true, index: true },
  discordUserId: { type: String, required: true },
  robloxUserId: String,
  points: { type: Number, default: 0 },
  totalSpendRobux: { type: Number, default: 0 },
  totalSpendGbp: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});
customerSchema.index({ guildId: 1, discordUserId: 1 }, { unique: true });

const auditSchema = new Schema({
  guildId: { type: String, index: true },
  actorId: String,
  action: { type: String, required: true },
  targetId: String,
  details: Schema.Types.Mixed
}, { timestamps: true });

const setupSessionSchema = new Schema({
  guildId: { type: String, required: true, unique: true },
  actorId: String,
  step: { type: String, default: "welcome" },
  draft: Schema.Types.Mixed
}, { timestamps: true });

module.exports = {
  GuildConfig: mongoose.model("GuildConfig", guildConfigSchema),
  Product: mongoose.model("Product", productSchema),
  Order: mongoose.model("Order", orderSchema),
  Subscription: mongoose.model("Subscription", subscriptionSchema),
  Customer: mongoose.model("Customer", customerSchema),
  AuditLog: mongoose.model("AuditLog", auditSchema),
  SetupSession: mongoose.model("SetupSession", setupSessionSchema),
  Review: mongoose.model("Review", reviewSchema),
  AnalyticsEvent: mongoose.model("AnalyticsEvent", analyticsEventSchema)
};
