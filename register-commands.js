const { InteractionContextType } = require("discord.js");
const commands = [
  require("./commands/setup"),
  require("./commands/store"),
  require("./commands/settings"),
  require("./commands/owner"),
  require("./commands/loyalty")
];
// Every command works on server data, so keep them out of DMs.
const body = commands.map(c => c.command.setContexts(InteractionContextType.Guild).toJSON());

module.exports = { commands, body };
