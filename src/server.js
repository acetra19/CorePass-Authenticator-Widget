const dotenv = require("dotenv");
const { createDemoApp } = require("./create-demo-app");

dotenv.config();

const port = process.env.APP_PORT
  ? Number(process.env.APP_PORT)
  : process.env.PORT
  ? Number(process.env.PORT)
  : 3000;
const appBaseUrl = process.env.APP_BASE_URL || `http://localhost:${port}`;

const app = createDemoApp({
  appBaseUrl,
  sessionLifetimeMs: process.env.COREPASS_SESSION_TTL_MS
    ? Number(process.env.COREPASS_SESSION_TTL_MS)
    : undefined
});

app.listen(port, "0.0.0.0", () => {
  console.log(`CorePass Authenticator demo listening on ${appBaseUrl}`);
});
