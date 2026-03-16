const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createCorePassClient,
  generateQrCodeDataUrl,
  canonicalizeJson
} = require("../src");

const silentLogger = {
  async log() {}
};

test("createLoginSession returns a CorePass login URI and session metadata", () => {
  const client = createCorePassClient({
    appBaseUrl: "https://demo.example.com",
    callbackPath: "/auth/corepass/callback"
  }, silentLogger);

  const session = client.createLoginSession();

  assert.match(session.sessionId, /^[a-f0-9]{32}$/);
  assert.match(
    session.loginUri,
    /^corepass:login\/\?sess=[a-f0-9]{32}&conn=https%3A%2F%2Fdemo\.example\.com%2Fauth%2Fcorepass%2Fcallback&type=callback$/
  );
  assert.ok(session.createdAt instanceof Date);
  assert.ok(session.expiresAt instanceof Date);
});

test("buildLoginUri creates app-link URIs for mobile flows", () => {
  const client = createCorePassClient({
    appBaseUrl: "https://demo.example.com"
  }, silentLogger);

  const uri = client.buildLoginUri({
    sessionId: "abc123",
    connectionUrl: "https://demo.example.com/",
    type: "app-link"
  });

  assert.equal(
    uri,
    "corepass:login/?sess=abc123&conn=https%3A%2F%2Fdemo.example.com%2F&type=app-link"
  );
});

test("completeLoginFromCallback authenticates a pending session", async () => {
  const client = createCorePassClient({
    appBaseUrl: "https://demo.example.com"
  }, silentLogger);
  const session = client.createLoginSession();

  const result = await client.completeLoginFromCallback(
    {
      session: session.sessionId,
      coreID: "cb12" + "a".repeat(114),
      signature: "deadbeef"
    },
    {
      "user-agent": "node:test"
    }
  );

  assert.equal(result.user.id, "cb12" + "a".repeat(114));
  assert.equal(result.session.status, "authenticated");
  assert.equal(result.session.user.id, "cb12" + "a".repeat(114));
});

test("expired sessions are pruned before callback completion", async () => {
  const client = createCorePassClient({
    appBaseUrl: "https://demo.example.com",
    sessionLifetimeMs: 5
  }, silentLogger);
  const session = client.createLoginSession();

  await new Promise((resolve) => setTimeout(resolve, 20));

  await assert.rejects(
    () =>
      client.completeLoginFromCallback({
        session: session.sessionId,
        coreID: "cb12" + "b".repeat(114),
        signature: "feedface"
      }),
    /Unknown or expired CorePass session/
  );
});

test("generateQrCodeDataUrl creates a local PNG data URL", async () => {
  const dataUrl = await generateQrCodeDataUrl("corepass:login/?sess=abc");

  assert.match(dataUrl, /^data:image\/png;base64,/);
});

test("canonicalizeJson sorts nested object keys deterministically", () => {
  const canonical = canonicalizeJson({
    z: 1,
    a: {
      y: 2,
      b: 3
    }
  });

  assert.deepEqual(canonical, {
    a: {
      b: 3,
      y: 2
    },
    z: 1
  });
});
