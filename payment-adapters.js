/**
 * Payment adapters intentionally fail closed.
 * Implement these methods only against current official provider documentation.
 * Never treat Gamepass ownership, screenshots, or a pasted transaction ID as payment proof.
 */
class PaymentNotConfiguredError extends Error {
  constructor(provider) { super(`${provider} verification is not configured`); this.name = "PaymentNotConfiguredError"; }
}
const roblox = {
  async verifyTransaction() { throw new PaymentNotConfiguredError("Roblox"); }
};
const clearlyDev = {
  async verifyTransaction() { throw new PaymentNotConfiguredError("Clearly Dev"); }
};
module.exports = { roblox, clearlyDev, PaymentNotConfiguredError };
