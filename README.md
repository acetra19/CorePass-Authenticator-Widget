# CorePass Authenticator Widget

Reusable Node.js toolkit for **CorePass QR login** and **passkey/KYC payload verification**.

The repository now has two roles:

- **npm package API** for Express-based integrations.
- **demo app** that shows the QR login flow end to end.

The QR code is generated **locally inside the project** with the `qrcode` package. No third-party QR image service is used. On mobile devices the demo uses a dedicated CorePass **app-link** deeplink instead of the QR callback URI, so the same phone can open the CorePass app directly and return the result through query parameters.

## What is included

- `createCorePassClient(...)`
  Creates and tracks login sessions in memory.
- `createCorePassRouter(...)`
  Mountable Express router for session creation, callback handling, polling and `/corepass/passkey-data`.
- `createDemoApp(...)`
  Demo server with static pages for local testing.
- `generateQrCodeDataUrl(...)`
  Generates a PNG data URL directly from the `corepass:login` URI.
- `verifyPasskeySignature(...)`
  Verifies Ed448 signed CorePass passkey payloads.

## Install

```bash
npm install
```

## Run the demo

```bash
npm run dev
```

Default URL: `http://localhost:3000`

### Test the mobile view on your local network

To test the mobile UI and the CorePass app-link flow on a phone, replace `localhost` with the current local IP address of your development machine and open that address on the phone.

Example:

```bash
APP_BASE_URL=http://192.168.178.42:3000 npm run dev
```

Then open `http://192.168.178.42:3000` on the phone browser. This works when the phone and the development machine are in the same local network. `localhost` on the phone points to the phone itself, not to your computer.

Optional environment variables:

- `APP_PORT`
- `PORT`
- `APP_BASE_URL`
- `COREPASS_SESSION_TTL_MS`

## Package usage

```js
const express = require("express");
const { createCorePassRouter } = require("corepass-authenticator-widget");

const app = express();

app.use(
  createCorePassRouter({
    appBaseUrl: "https://your-app.example",
    callbackPath: "/auth/corepass/callback",
    sessionLifetimeMs: 5 * 60 * 1000
  })
);

app.listen(3000);
```

This exposes:

- `POST /auth/corepass/session`
- `POST /auth/corepass/callback`
- `GET /auth/corepass/session/:id`
- `POST /corepass/passkey-data`

`POST /auth/corepass/session` returns:

```json
{
  "sessionId": "9ebdf5d1807f8e1cf80d7f9d7a07d590",
  "loginUri": "corepass:login/?sess=...&conn=...&type=callback",
  "appLinkUri": "corepass:login/?sess=...&conn=...&type=app-link",
  "qrCodeDataUrl": "data:image/png;base64,...",
  "createdAt": "2026-03-16T07:00:00.000Z",
  "expiresAt": "2026-03-16T07:05:00.000Z"
}
```

## Callback verification hook

The demo accepts the callback payload and marks the session as authenticated. If you want stricter validation before a session is accepted, pass a custom `verifyCallback` function:

```js
app.use(
  createCorePassRouter({
    appBaseUrl: "https://your-app.example",
    verifyCallback: async (payload, context) => {
      if (!payload.signature) {
        throw new Error("Missing signature");
      }
    }
  })
);
```

## Passkey verification

`POST /corepass/passkey-data` checks:

- required fields
- timestamp freshness
- canonical JSON serialization
- Ed448 signature validity
- public key resolution from `X-Public-Key` or CoreID

Low-level exports are available too:

```js
const {
  verifyPasskeySignature,
  canonicalizeJson,
  getPublicKeyFromHeaders
} = require("corepass-authenticator-widget");
```

## Development

Run tests:

```bash
npm test
```

## Current limitations

- Session storage is in memory only.
- The demo callback flow is a reference implementation, not a production auth system.
- Real-world deployments should add persistent storage, signature validation rules for the login callback and replay protection.
