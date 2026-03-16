function canonicalizeJson(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson);
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const result = {};
    for (const [k, v] of entries) {
      result[k] = canonicalizeJson(v);
    }
    return result;
  }
  return value;
}

function hexToBytes(hex) {
  const cleaned = hex.trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]*$/i.test(cleaned) || cleaned.length % 2 !== 0) {
    throw new Error("Invalid hex string");
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return bytes;
}

function getEd448PublicKeyFromCoreId(coreId, explicitPublicKeyHex) {
  if (explicitPublicKeyHex) {
    const pkBytes = hexToBytes(explicitPublicKeyHex);
    if (pkBytes.length !== 57) {
      throw new Error("X-Public-Key must be 57 bytes (114 hex chars)");
    }
    return pkBytes;
  }

  const id = coreId.trim().toLowerCase();
  const match = id.match(/^(cb|ce|ab)[0-9]{2}([a-f0-9]{40}|[a-f0-9]{114})$/);
  if (!match) {
    throw new Error("Invalid Core ID format");
  }
  const bban = match[2];
  if (bban.length === 40) {
    throw new Error(
      "Short-form Core ID cannot be used for signature verification without X-Public-Key"
    );
  }
  const pkBytes = hexToBytes(bban);
  if (pkBytes.length !== 57) {
    throw new Error("Core ID BBAN must be 57 bytes for Ed448 public key");
  }
  return pkBytes;
}

function getPublicKeyFromHeaders(headers, coreId) {
  const headerValue = headers["x-public-key"] || headers["X-Public-Key"];

  if (headerValue && typeof headerValue === "string") {
    const val = headerValue.trim();
    if (/^[0-9a-f]{114}$/i.test(val)) {
      return getEd448PublicKeyFromCoreId(coreId, val);
    }
    const buf = Buffer.from(val, "base64");
    return getEd448PublicKeyFromCoreId(coreId, buf.toString("hex"));
  }

  return getEd448PublicKeyFromCoreId(coreId);
}

async function verifyPasskeySignature(body, headers, signaturePath) {
  const { coreId, credentialId, timestamp, userData } = body;
  const signatureHeader = headers["x-signature"] || headers["X-Signature"];

  if (!signatureHeader || !coreId || !credentialId || !timestamp) {
    throw new Error("Missing required fields for /passkey/data verification");
  }

  const publicKey = getPublicKeyFromHeaders(headers, coreId);

  const canonicalBody = canonicalizeJson({
    coreId,
    credentialId,
    timestamp,
    userData
  });
  const canonicalJson = JSON.stringify(canonicalBody);
  const input = `POST\n${signaturePath}\n${canonicalJson}`;

  const msg = Buffer.from(input, "utf8");
  const sigBytes = hexToBytes(signatureHeader);

  const { ed448 } = await import("@noble/curves/ed448.js");
  const ok = ed448.verify(sigBytes, msg, publicKey);
  if (!ok) {
    throw new Error("Invalid Ed448 signature for /passkey/data");
  }
}

async function handlePasskeyData(req, res) {
  try {
    const body = req.body || {};

    if (!body.coreId || !body.credentialId || !body.timestamp) {
      return res.status(400).json({
        ok: false,
        error: "missing_fields",
        details: "coreId, credentialId and timestamp are required"
      });
    }

    const nowMicros = BigInt(Date.now()) * 1000n;
    try {
      const tsMicros = BigInt(body.timestamp);
      const diff = nowMicros > tsMicros ? nowMicros - tsMicros : tsMicros - nowMicros;
      const tenMinutesMicros = 10n * 60n * 1000n * 1000n;
      if (diff > tenMinutesMicros) {
        return res.status(400).json({
          ok: false,
          error: "timestamp_out_of_range"
        });
      }
    } catch (e) {
      return res.status(400).json({
        ok: false,
        error: "invalid_timestamp"
      });
    }

    await verifyPasskeySignature(body, req.headers, "/corepass/passkey-data");

    return res.json({
      ok: true,
      coreId: body.coreId,
      credentialId: body.credentialId,
      timestamp: body.timestamp,
      userData: body.userData || null
    });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: "verification_failed",
      details: err instanceof Error ? err.message : String(err)
    });
  }
}

module.exports = {
  canonicalizeJson,
  getPublicKeyFromHeaders,
  verifyPasskeySignature,
  handlePasskeyData
};
