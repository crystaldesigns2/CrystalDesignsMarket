const required = ["DISCORD_TOKEN", "DISCORD_CLIENT_ID", "MONGODB_URI", "BOT_OWNER_ID"];
function validateEnv() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
}
module.exports = { validateEnv };
