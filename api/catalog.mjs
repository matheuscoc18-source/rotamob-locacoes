// Public, read-only inventory. No authentication or personal data is processed here.
const PAGE_SIZE = 200;
const MAX_PAGES = 25;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (body, status = 200, extra = {}) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });

export function createHandler({ env = process.env, requestFetch = globalThis.fetch } = {}) {
  return async function catalog(request) {
    if (request.method !== "GET") return json({ error: "Método não permitido." }, 405, { Allow: "GET" });
    const query = new URL(request.url).searchParams;
    const state = query.get("state");
    if ([...query.keys()].some(key => key !== "state") || query.getAll("state").length > 1 ||
        (state !== null && !/^[A-Z]{2}$/.test(state))) {
      return json({ error: "Filtro inválido." }, 400);
    }
    const key = env.SUPABASE_PUBLISHABLE_KEY;
    let origin;
    try {
      const u = new URL(env.SUPABASE_URL);
      if (u.protocol !== "https:" || !/^[a-z0-9]+\.supabase\.co$/.test(u.hostname) ||
          u.port || u.username || u.password || u.pathname !== "/" || u.search || u.hash ||
          !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || "")) throw new Error("config");
      origin = u.origin;
    } catch {
      return json({ error: "Catálogo temporariamente indisponível." }, 503);
    }
    try {
      const cities = new Map();
      const seen = new Set();
      for (let page = 0; page < MAX_PAGES; page++) {
        const endpoint = new URL("/rest/v1/rm_inventory", origin);
        endpoint.searchParams.set("select", "id,quantity,model:rm_models!inner(id,name,daily_cents,published),location:rm_locations!inner(id,state,city,reference_point,active)");
        endpoint.searchParams.set("quantity", "gt.0");
        endpoint.searchParams.set("model.published", "eq.true");
        endpoint.searchParams.set("location.active", "eq.true");
        if (state) endpoint.searchParams.set("location.state", "eq." + state);
        endpoint.searchParams.set("order", "id.asc");
        endpoint.searchParams.set("limit", String(PAGE_SIZE));
        endpoint.searchParams.set("offset", String(page * PAGE_SIZE));
        const upstream = await requestFetch(endpoint, {
          headers: { apikey: key, Accept: "application/json" },
          redirect: "error", signal: AbortSignal.timeout(6000)
        });
        if (!upstream.ok) throw new Error("upstream");
        const rows = await upstream.json();
        if (!Array.isArray(rows) || rows.length > PAGE_SIZE) throw new Error("invalid data");
        for (const { id, quantity, model, location } of rows) {
          if (typeof id !== "string" || seen.has(id)) throw new Error("invalid inventory");
          seen.add(id);
          if (!model?.published || !location?.active || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
          if (state && location.state !== state) continue;
          if (typeof location.id !== "string" || typeof model.id !== "string" ||
              typeof location.city !== "string" || typeof location.state !== "string" ||
              typeof model.name !== "string" || !Number.isSafeInteger(model.daily_cents) ||
              model.daily_cents <= 0) throw new Error("invalid catalog");
          let city = cities.get(location.id);
          if (!city) {
            city = { id: location.id, state: location.state, city: location.city,
              referencePoint: location.reference_point || null, models: [] };
            cities.set(location.id, city);
          }
          city.models.push({ id: model.id, name: model.name, dailyCents: model.daily_cents, quantity });
        }
        if (rows.length < PAGE_SIZE) {
          return json({ cities: [...cities.values()].map(city => ({
            ...city, meetsThreeModelTarget: new Set(city.models.map(m => m.id)).size >= 3
          })) });
        }
      }
      throw new Error("catalog limit");
    } catch {
      // No fallback stock, test data or upstream diagnostics in public responses.
      return json({ error: "Catálogo temporariamente indisponível." }, 503);
    }
  };
}
export default { fetch: createHandler() };
