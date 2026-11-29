import assert from "node:assert/strict";
import { createHash, createHmac, generateKeyPairSync, verify } from "node:crypto";
import test from "node:test";
import {
  QRIS_PATH,
  buildQrisStringToSign,
  createTimestamp,
  hashBody,
  signAsymmetric,
  signSymmetric,
  verifyNotificationSignature,
} from "./doku-snap.js";

test("createTimestamp formats WIB ISO-8601", () => {
  assert.equal(createTimestamp(new Date("2026-11-29T00:00:00Z")), "2026-11-29T07:00:00+07:00");
  assert.match(createTimestamp(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
});

test("hashBody returns lowercase SHA-256 hex", () => {
  assert.match(hashBody("{}"), /^[0-9a-f]{64}$/);
});

test("buildQrisStringToSign follows the SNAP format", () => {
  const body = "{\"partnerReferenceNo\":\"x\"}";
  assert.equal(
    buildQrisStringToSign({ accessToken: "token", body, timestamp: "2026-11-29T07:00:00+07:00" }),
    `POST:${QRIS_PATH}:token:${hashBody(body)}:2026-11-29T07:00:00+07:00`,
  );
});

test("signAsymmetric produces a valid RSA-SHA256 signature", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const clientId = "BRN-0264-1795878378451";
  const timestamp = "2026-11-29T07:00:00+07:00";
  const signature = signAsymmetric({ privateKey, clientId, timestamp });
  assert.equal(
    verify("RSA-SHA256", Buffer.from(`${clientId}|${timestamp}`), publicKey, Buffer.from(signature, "base64")),
    true,
  );
});

test("signSymmetric matches HMAC-SHA512 Base64", () => {
  const secretKey = "SK-test";
  const accessToken = "token";
  const body = "{\"partnerReferenceNo\":\"x\"}";
  const timestamp = "2026-11-29T07:00:00+07:00";
  const expected = createHmac("sha512", secretKey)
    .update(buildQrisStringToSign({ accessToken, body, timestamp }))
    .digest("base64");
  assert.equal(signSymmetric({ secretKey, accessToken, body, timestamp }), expected);
});

function buildDokuNotification({ secretKey, rawBody }) {
  const clientId = "BRN-0264-1795878378451";
  const requestId = "req-123";
  const requestTimestamp = "2026-11-29T07:00:00+07:00";
  const target = "/api/payment/doku-webhook";
  const digest = createHash("sha256").update(rawBody).digest("base64");
  const stringToSign = [
    `Client-Id:${clientId}`,
    `Request-Id:${requestId}`,
    `Request-Timestamp:${requestTimestamp}`,
    `Request-Target:${target}`,
    `Digest:${digest}`,
  ].join("\n");
  const signature = `HMACSHA256=${createHmac("sha256", secretKey).update(stringToSign).digest("base64")}`;
  return new Request(`http://localhost${target}`, {
    method: "POST",
    headers: {
      "client-id": clientId,
      "request-id": requestId,
      "request-timestamp": requestTimestamp,
      signature,
    },
    body: rawBody,
  });
}

test("verifyNotificationSignature accepts a valid DOKU notification", () => {
  process.env.DOKU_SECRET_KEY = "SK-test";
  const rawBody = JSON.stringify({ latestTransactionStatus: "00" });
  assert.equal(verifyNotificationSignature(buildDokuNotification({ secretKey: "SK-test", rawBody }), rawBody), true);
});

test("verifyNotificationSignature rejects a forged signature", () => {
  process.env.DOKU_SECRET_KEY = "SK-test";
  const rawBody = JSON.stringify({ latestTransactionStatus: "00" });
  const request = buildDokuNotification({ secretKey: "SK-wrong", rawBody });
  assert.equal(verifyNotificationSignature(request, rawBody), false);
});

