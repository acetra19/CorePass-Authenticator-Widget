const { createCorePassClient, ConsoleAuditLogger } = require("./corepass-auth-server");
const { createCorePassRouter } = require("./corepass-router");
const { createDemoApp } = require("./create-demo-app");
const {
  canonicalizeJson,
  getPublicKeyFromHeaders,
  verifyPasskeySignature,
  handlePasskeyData
} = require("./corepass-passkey");
const { generateQrCodeDataUrl } = require("./corepass-qr");

module.exports = {
  createCorePassClient,
  ConsoleAuditLogger,
  createCorePassRouter,
  createDemoApp,
  canonicalizeJson,
  getPublicKeyFromHeaders,
  verifyPasskeySignature,
  handlePasskeyData,
  generateQrCodeDataUrl
};
