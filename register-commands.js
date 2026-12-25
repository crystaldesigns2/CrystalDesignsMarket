const { InteractionContextType } = require("discord.js");
const commands = [
  require("./setup"),
  require("./store"),
  require("./settings"),
  require("./owner"),
  require("./loyalty"),
  require("./review"),
  require("./analytics")
];
// Every command works on server data, so keep them out of DMs.
const body = commands.map(c => c.command.setContexts(InteractionContextType.Guild).toJSON());

module.exports = { commands, body };
