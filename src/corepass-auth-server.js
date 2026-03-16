const crypto = require("crypto");

class ConsoleAuditLogger {
  async log(event) {
    const { userId, ip, userAgent, timestamp, result, reason } = event;
    console.log(
      JSON.stringify({
        type: "corepass_login",
        userId,
        ip,
        userAgent,
        timestamp: timestamp.toISOString(),
        result,
        reason
      })
    );
  }
}

function generateSessionId() {
  return crypto.randomBytes(16).toString("hex");
}

function normalizeBaseUrl(appBaseUrl) {
  if (!appBaseUrl || typeof appBaseUrl !== "string") {
    throw new Error("appBaseUrl is required");
  }

  return appBaseUrl.replace(/\/+$/, "");
}

function normalizeCallbackPayload(body) {
  return {
    signature: body?.signature,
    sessionId: body?.session || body?.sessionId,
    coreId: body?.coreID || body?.coreId
  };
}

function getRequestIp(headers) {
  const ipHeader = headers["x-forwarded-for"] || headers["x-real-ip"] || "";
  return typeof ipHeader === "string" ? ipHeader.split(",")[0].trim() : "";
}

function createCorePassClient(config = {}, auditLogger) {
  const logger = auditLogger || new ConsoleAuditLogger();
  const sessions = new Map();
  const callbackPath = config.callbackPath || "/auth/corepass/callback";
  const baseUrl = normalizeBaseUrl(config.appBaseUrl);
  const sessionLifetimeMs = config.sessionLifetimeMs ?? 5 * 60 * 1000;
  const verifyCallback =
    typeof config.verifyCallback === "function" ? config.verifyCallback : null;

  function buildCallbackUrl() {
    return `${baseUrl}${callbackPath}`;
  }

  function buildLoginUri({
    sessionId,
    connectionUrl,
    type = "callback",
    coreId = ""
  }) {
    if (!sessionId) {
      throw new Error("sessionId is required");
    }

    if (!connectionUrl) {
      throw new Error("connectionUrl is required");
    }

    const encodedCoreId = coreId ? encodeURIComponent(coreId) : "";
    const actionPath = `login/${encodedCoreId}`;

    return (
      `corepass:${actionPath}?` +
      `sess=${encodeURIComponent(sessionId)}` +
      `&conn=${encodeURIComponent(connectionUrl)}` +
      `&type=${encodeURIComponent(type)}`
    );
  }

  function pruneExpiredSessions(now = Date.now()) {
    for (const [sessionId, record] of sessions.entries()) {
      if (record.expiresAt.getTime() <= now) {
        sessions.delete(sessionId);
      }
    }
  }

  function createLoginSession(options = {}) {
    pruneExpiredSessions();

    const sessionId = generateSessionId();
    const callbackUrl = buildCallbackUrl();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + sessionLifetimeMs);
    const loginUri = buildLoginUri({
      sessionId,
      connectionUrl: callbackUrl,
      type: "callback"
    });

    sessions.set(sessionId, {
      id: sessionId,
      status: "pending",
      createdAt,
      expiresAt,
      metadata: options.metadata || null
    });

    return { sessionId, loginUri, createdAt, expiresAt };
  }

  async function completeLoginFromCallback(body, headers = {}) {
    pruneExpiredSessions();

    const payload = normalizeCallbackPayload(body);
    const { signature, sessionId, coreId } = payload;

    if (!signature || !sessionId || !coreId) {
      await auditLoginFromHeaders(headers, "failure", coreId || "unknown", "Missing signature/session/coreId");
      throw new Error("Invalid CorePass payload");
    }

    const record = sessions.get(sessionId);
    if (!record) {
      await auditLoginFromHeaders(headers, "failure", coreId, "Unknown session");
      throw new Error("Unknown or expired CorePass session");
    }

    if (verifyCallback) {
      await verifyCallback(payload, { headers, session: record });
    }

    record.status = "authenticated";
    record.coreId = coreId;
    record.signature = signature;
    record.authenticatedAt = new Date();

    const user = { id: coreId };
    await auditLoginFromHeaders(headers, "success", user.id);

    return { user, session: getSession(sessionId) };
  }

  function getSession(sessionId) {
    pruneExpiredSessions();

    const record = sessions.get(sessionId);
    if (!record) {
      return undefined;
    }

    const info = {
      id: record.id,
      status: record.status,
      createdAt: record.createdAt.toISOString(),
      expiresAt: record.expiresAt.toISOString()
    };

    if (record.status === "authenticated" && record.coreId) {
      info.user = { id: record.coreId };
      info.authenticatedAt = record.authenticatedAt.toISOString();
    }

    return info;
  }

  async function auditLoginFromHeaders(headers, result, userId, reason) {
    await logger.log({
      userId,
      ip: getRequestIp(headers),
      userAgent: typeof headers["user-agent"] === "string" ? headers["user-agent"] : "",
      timestamp: new Date(),
      result,
      reason
    });
  }

  return {
    buildLoginUri,
    createLoginSession,
    completeLoginFromCallback,
    getSession,
    auditLoginFromHeaders,
    pruneExpiredSessions
  };
}

module.exports = {
  createCorePassClient,
  ConsoleAuditLogger
};
