import assert from "node:assert/strict";
import test from "node:test";
import { createMenuSchema, updateMenuSchema } from "./menu-schema.js";

const validMenu = {
  name: "Ayam Penyet",
  category: "Makanan",
  price: 12000,
};

test("accepts a valid menu", () => {
  assert.equal(createMenuSchema.safeParse(validMenu).success, true);
});

test("trims menu name and category", () => {
  const result = createMenuSchema.safeParse({
    ...validMenu,
    name: " Ayam Penyet ",
    category: " Makanan ",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.name, "Ayam Penyet");
  assert.equal(result.data.category, "Makanan");
});

test("rejects a menu name shorter than two characters", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, name: "A" }).success, false);
});

test("rejects a category shorter than two characters", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, category: "A" }).success, false);
});

test("rejects a zero menu price", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, price: 0 }).success, false);
});

test("rejects a negative menu price", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, price: -1000 }).success, false);
});

test("rejects a fractional menu price", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, price: 12000.5 }).success, false);
});

test("accepts a local image path", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, image: "/menus/ayam-penyet.webp" }).success, true);
});

test("accepts an HTTPS image URL", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, image: "https://example.com/menu.webp" }).success, true);
});

test("rejects a protocol-relative image URL", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, image: "//example.com/menu.webp" }).success, false);
});

test("rejects an unsupported image data URL", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, image: "data:image/gif;base64,abc" }).success, false);
});

test("accepts a nullable description and unavailable status", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, description: null, available: false }).success, true);
});

test("rejects a description longer than one thousand characters", () => {
  assert.equal(createMenuSchema.safeParse({ ...validMenu, description: "x".repeat(1001) }).success, false);
});

test("accepts a partial menu update", () => {
  assert.equal(updateMenuSchema.safeParse({ price: 12000 }).success, true);
});

test("rejects an invalid price in a partial menu update", () => {
  assert.equal(updateMenuSchema.safeParse({ price: 0 }).success, false);
});
