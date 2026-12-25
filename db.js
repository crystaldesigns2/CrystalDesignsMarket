const mongoose = require("mongoose");
async function connectDatabase() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000
  });
  console.log("[database] MongoDB connected");
}
module.exports = { connectDatabase };
