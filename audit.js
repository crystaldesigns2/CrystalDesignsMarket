const { AuditLog } = require("./models");
async function audit(guildId, actorId, action, targetId = null, details = {}) {
  try { await AuditLog.create({ guildId, actorId, action, targetId, details }); }
  catch (error) { console.error("[audit] Failed to write audit record:", error.message); }
}
module.exports = { audit };
