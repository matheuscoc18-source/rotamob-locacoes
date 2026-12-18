import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../api/catalog.mjs";

const env = { SUPABASE_URL: "https://testproject.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };
const req = (path = "", method = "GET") => new Request("https://example.test/api/catalog" + path, { method });
const row = (id, extra = {}) => ({
  id, quantity: 2,
  model: { id: "model-" + id, name: "Moto " + id, daily_cents: 2500, published: true },
  location: { id: "loc", state: "MG", city: "Cidade de teste", active: true, reference_point: null },
  ...extra
});
const handler = rows => createHandler({ env, requestFetch: async () => Response.json(rows) });

test("empty inventory stays empty", async () => {
  const res = await handler([])(req());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { cities: [] });
  assert.equal(res.headers.get("cache-control"), "no-store");
});
test("only valid stock is displayed and three distinct models meet target", async () => {
  const res = await handler([row("1"), row("2"), row("3"), row("4", {quantity: 0}),
    row("5", {model: {...row("5").model, published: false}}),
    row("6", {location: {...row("6").location, active: false}})])(req());
  const data = await res.json();
  assert.equal(data.cities[0].models.length, 3);
  assert.equal(data.cities[0].meetsThreeModelTarget, true);
});
test("one model is not inflated to three", async () => {
  const res = await handler([row("1")])(req());
  assert.equal((await res.json()).cities[0].meetsThreeModelTarget, false);
});
test("write methods are denied", async () => {
  assert.equal((await handler([])(req("", "POST"))).status, 405);
});
test("bad filters and duplicate filters are denied without database access", async () => {
  const h = createHandler({env, requestFetch: () => assert.fail("unexpected call")});
  assert.equal((await h(req("?state=MG&state=SP"))).status, 400);
  assert.equal((await h(req("?state=mg"))).status, 400);
  assert.equal((await h(req("?select=*"))).status, 400);
});
test("uses a publishable key, server-side query and no client authorization", async () => {
  const h = createHandler({env, requestFetch: async (url, options) => {
    assert.equal(url.hostname, "testproject.supabase.co");
    assert.equal(url.searchParams.get("location.state"), "eq.MG");
    assert.equal(url.searchParams.get("quantity"), "gt.0");
    assert.equal(options.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(options.headers.Authorization, undefined);
    return Response.json([]);
  }});
  assert.equal((await h(req("?state=MG"))).status, 200);
});
test("missing or privileged key rejected", async () => {
  for (const e of [{}, {...env, SUPABASE_PUBLISHABLE_KEY:"sb_secret_test"}]) {
    const h = createHandler({env:e, requestFetch: () => assert.fail("unexpected call")});
    assert.equal((await h(req())).status, 503);
  }
});
test("upstream error returns generic unavailable, never fake availability", async () => {
  const h = createHandler({env, requestFetch: async () => new Response("internal detail", {status:500})});
  const res = await h(req());
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), {error:"Catálogo temporariamente indisponível."});
});
test("pagination collects full pages and rejects duplicates", async () => {
  const first = Array.from({length:200}, (_, i) => row(String(i)));
  let n = 0;
  const h = createHandler({env, requestFetch: async () => Response.json(n++ === 0 ? first : [row("200")])});
  const result = await (await h(req())).json();
  assert.equal(result.cities[0].models.length, 201);
  n = 0;
  const bad = createHandler({env, requestFetch: async () => Response.json(n++ === 0 ? first : [first[0]])});
  assert.equal((await bad(req())).status, 503);
});
