import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupTikTokLink, normalizeTikTokUrl } from "./tiktokLookup.js";

test("TikTok URLs must use an approved host and HTTPS", () => {
  assert.equal(normalizeTikTokUrl("http://127.0.0.1:8080/tiktok.com"), null);
  assert.equal(normalizeTikTokUrl("https://tiktok.com.attacker.test/@user"), null);
  assert.equal(normalizeTikTokUrl("https://user@www.tiktok.com/@user"), null);
  assert.equal(normalizeTikTokUrl("http://www.tiktok.com/@user").protocol, "https:");
});

test("a TikTok substring in a private-host URL is rejected without fetching", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("unexpected fetch");
  };
  try {
    const result = await lookupTikTokLink("http://127.0.0.1:8080/tiktok.com");
    assert.equal(result.valid, false);
    assert.equal(result.message, "invalid_tiktok_url");
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
