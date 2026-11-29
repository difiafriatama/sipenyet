import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { checkoutSignature, verifyCheckoutSignature } from "./doku-checkout.js";

test("checkoutSignature matches manual HMACSHA256 formula", () => {
  const rawBody = JSON.stringify({ order: { amount: 15000 } });
  const requestTimestamp = "2026-01-01T00:00:00Z";
  const signature = checkoutSignature({
    clientId: "BRN-test",
    secretKey: "SK-test",
    requestId: "req-1",
    requestTimestamp,
    rawBody,
    target: "/checkout/v1/payment",
  });
  const digest = createHash("sha256").update(rawBody).digest("base64");
  const stringToSign = [
    "Client-Id:BRN-test",
    "Request-Id:req-1",
    `Request-Timestamp:${requestTimestamp}`,
    "Request-Target:/checkout/v1/payment",
    `Digest:${digest}`,
  ].join("\n");
  const expected = `HMACSHA256=${createHmac("sha256", "SK-test").update(stringToSign).digest("base64")}`;
  assert.equal(signature, expected);
});

test("verifyCheckoutSignature accepts a valid notification and rejects a forged one", () => {
  process.env.DOKU_SECRET_KEY = "SK-test";
  const rawBody = JSON.stringify({ order: { invoice_number: "SP-1" }, transaction: { status: "SUCCESS" } });
  const base = {
    clientId: "BRN-test",
    secretKey: "SK-test",
    requestId: "req-1",
    requestTimestamp: "2026-01-01T00:00:00Z",
    rawBody,
    target: "/api/payment/doku-webhook",
  };
  const signature = checkoutSignature(base);
  const makeRequest = (sig) => new Request("http://localhost/api/payment/doku-webhook", {
    method: "POST",
    headers: {
      "client-id": base.clientId,
      "request-id": base.requestId,
      "request-timestamp": base.requestTimestamp,
      signature: sig,
    },
    body: rawBody,
  });
  assert.equal(verifyCheckoutSignature(makeRequest(signature), rawBody), true);
  assert.equal(verifyCheckoutSignature(makeRequest("HMACSHA256=forged"), rawBody), false);
});
