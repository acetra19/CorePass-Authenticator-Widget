const express = require("express");
const path = require("path");
const { createCorePassRouter } = require("./corepass-router");

function createDemoApp(options = {}) {
  const app = express();
  const publicDir = options.publicDir || path.join(__dirname, "public");

  if (options.requestLogging !== false) {
    app.use((req, res, next) => {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
      next();
    });
  }

  app.use(
    createCorePassRouter({
      appBaseUrl: options.appBaseUrl,
      callbackPath: options.callbackPath || "/auth/corepass/callback",
      sessionLifetimeMs: options.sessionLifetimeMs,
      verifyCallback: options.verifyCallback,
      qrCode: options.qrCode
    })
  );

  app.get("/", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  app.use(express.static(publicDir));

  return app;
}

module.exports = {
  createDemoApp
};
