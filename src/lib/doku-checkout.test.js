import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { checkoutSignature, createCheckoutPayment, verifyCheckoutSignature } from "./doku-checkout.js";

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

test("DOKU checkout requests a 15-minute payment window", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalEnv = Object.fromEntries(
    ["DOKU_BASE_URL", "DOKU_CLIENT_ID", "DOKU_SECRET_KEY"].map((key) => [key, process.env[key]]),
  );
  let requestBody;
  let requestStartedAt;
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.DOKU_BASE_URL = "https://doku.test";
  process.env.DOKU_CLIENT_ID = "client-test";
  process.env.DOKU_SECRET_KEY = "secret-test";
  globalThis.fetch = async (_url, options) => {
    requestStartedAt = Date.now();
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      response: { payment: { url: "https://pay.test" }, order: { invoice_number: "SP-1" } },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const payment = await createCheckoutPayment({ orderNumber: "SP-1", trackingToken: "token", amount: 12000 });

  assert.equal(requestBody.payment.payment_due_date, 15);
  assert.ok(payment.expiresAt.getTime() >= requestStartedAt + 14 * 60 * 1000);
  assert.ok(payment.expiresAt.getTime() <= requestStartedAt + 15 * 60 * 1000 + 1000);
});
