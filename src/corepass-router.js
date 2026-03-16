const express = require("express");
const { createCorePassClient, ConsoleAuditLogger } = require("./corepass-auth-server");
const { handlePasskeyData } = require("./corepass-passkey");
const { generateQrCodeDataUrl } = require("./corepass-qr");

function createCorePassRouter(options = {}) {
  const router = express.Router();
  router.use(express.json());

  const client =
    options.client ||
    createCorePassClient(
      {
        appBaseUrl: options.appBaseUrl,
        callbackPath: options.callbackPath || "/auth/corepass/callback",
        sessionLifetimeMs: options.sessionLifetimeMs,
        verifyCallback: options.verifyCallback
      },
      options.auditLogger || new ConsoleAuditLogger()
    );

  const sessionPath = options.sessionPath || "/auth/corepass/session";
  const callbackPath = options.callbackPath || "/auth/corepass/callback";
  const sessionStatusPath = options.sessionStatusPath || "/auth/corepass/session/:id";
  const passkeyPath = options.passkeyPath || "/corepass/passkey-data";
  const normalizedBaseUrl = options.appBaseUrl.replace(/\/+$/, "");
  const appLinkReturnPath = options.appLinkReturnPath || "/";

  router.post(sessionPath, async (req, res) => {
    try {
      const session = client.createLoginSession({
        metadata: req.body?.metadata || null
      });
      const qrCodeDataUrl = await generateQrCodeDataUrl(session.loginUri, options.qrCode);
      const appLinkUri = client.buildLoginUri({
        sessionId: session.sessionId,
        connectionUrl: `${normalizedBaseUrl}${appLinkReturnPath}`,
        type: "app-link"
      });

      return res.json({
        sessionId: session.sessionId,
        loginUri: session.loginUri,
        appLinkUri,
        qrCodeDataUrl,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString()
      });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : "Unknown error"
      });
    }
  });

  router.post(callbackPath, async (req, res) => {
    try {
      const result = await client.completeLoginFromCallback(req.body, req.headers);
      return res.json({ ok: true, user: result.user, session: result.session });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : "Unknown error"
      });
    }
  });

  router.get(sessionStatusPath, (req, res) => {
    const session = client.getSession(req.params.id);
    if (!session) {
      return res.status(404).json({ ok: false, error: "Unknown or expired session" });
    }

    return res.json(session);
  });

  router.post(passkeyPath, handlePasskeyData);
  router.corePassClient = client;

  return router;
}

module.exports = {
  createCorePassRouter
};
