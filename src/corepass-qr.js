const QRCode = require("qrcode");

async function generateQrCodeDataUrl(value, options = {}) {
  if (!value || typeof value !== "string") {
    throw new Error("QR code value must be a non-empty string");
  }

  return QRCode.toDataURL(value, {
    errorCorrectionLevel: options.errorCorrectionLevel || "M",
    margin: options.margin ?? 1,
    width: options.width ?? 256,
    color: {
      dark: options.darkColor || "#111827",
      light: options.lightColor || "#ffffffff"
    }
  });
}

module.exports = {
  generateQrCodeDataUrl
};
