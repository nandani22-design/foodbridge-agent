// FoodBridge Agent — headless tests. Run: node test.mjs
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createRuntime, validateNetwork, validateManifest, loadPeerNetwork } from "./runtime.js";
import { createHandlers, parseDonation, checkSafety, matchReceivers } from "./agents.js";

const here = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}`); };

// --- JSON + network validation ---
const manifest = JSON.parse(await readFile(path.join(here, "agent-manifest.json"), "utf8"));
const network = JSON.parse(await readFile(path.join(here, "foodbridge-network.json"), "utf8"));
JSON.parse(await readFile(path.join(here, "links.json"), "utf8"));
JSON.parse(await readFile(path.join(here, "vercel.json"), "utf8"));
check("all JSON files parse", true);
const entry = validateManifest(manifest);
check("manifest front_man is food_bridge", entry.front_man === "food_bridge");
check("network validates with 5 agents", validateNetwork(network, entry.front_man).agentNames.length === 5);
const dup = structuredClone(network); dup.tools.push(structuredClone(dup.tools[1]));
check("duplicate agent rejected", (() => { try { validateNetwork(dup, "food_bridge"); return false; } catch { return true; } })());
const badRef = structuredClone(network); badRef.tools[0].tools.push("ghost_agent");
check("unknown delegation ref rejected", (() => { try { validateNetwork(badRef, "food_bridge"); return false; } catch { return true; } })());
check("bad front agent rejected", (() => { try { validateNetwork(network, "nobody"); return false; } catch { return true; } })());

// --- parsing: English ---
const london = parseDonation("Restaurant in London has 40 servings of pasta cooked 2 hours ago, pickup by 9 pm");
check("EN parse servings/city/hours", london.servings === 40 && london.city === "London" && london.hoursSinceCooked === 2);
check("EN parse deadline + source + gluten", london.pickupDeadline === "9 pm" && london.source === "restaurant" && london.allergens.includes("gluten"));
const bakery = parseDonation("Bakery in New York: 60 bread rolls baked this morning, still packaged");
check("EN bakery parse", bakery.servings === 60 && bakery.city === "New York" && bakery.category === "bakery" && bakery.packaged === true);

// --- parsing: Hinglish ---
const delhi = parseDonation("Shaadi me 80 logo ka veg khana bacha hai, 1 ghante pehle bana tha, Delhi me hai");
check("Hinglish parse servings/hours/city/veg", delhi.servings === 80 && delhi.hoursSinceCooked === 1 && delhi.city === "Delhi" && delhi.diet === "veg" && delhi.source === "wedding");
const fridge = parseDonation("Hostel me 30 logo ka khana fridge me rakha hai, 5 ghante pehle bana tha");
check("Hinglish refrigerated parse", fridge.refrigerated === true && fridge.hoursSinceCooked === 5 && fridge.servings === 30);

// --- safety verdicts genuinely vary ---
const verdictOf = (q, ov) => checkSafety(parseDonation(q, ov)).verdict;
check("1h room temp = rescue_now", verdictOf("Canteen in London has 20 servings of rice cooked 1 hour ago") === "rescue_now");
check("3h room temp = urgent", verdictOf("Canteen in London has 20 servings of rice cooked 3 hours ago") === "urgent");
check("6h room temp = not_safe", verdictOf("Canteen in Sydney has 50 servings of chicken curry cooked 6 hours ago, left at room temperature") === "not_safe");
check("refrigerated 6h = rescue_now", verdictOf("Canteen in London has 20 servings of dal cooked 6 hours ago, refrigerated") === "rescue_now");
check("refrigerated 30h = urgent", verdictOf("Canteen in London has 20 servings of dal cooked 30 hours ago, refrigerated") === "urgent");
check("raw chicken = not_safe", verdictOf("Restaurant in London has 10 servings of raw chicken, 1 hour ago") === "not_safe");
check("plate leftovers = not_safe", verdictOf("Event in London has 20 servings of pasta, already served plate leftovers, 1 hour ago") === "not_safe");
check("packaged bakery morning = rescue_now", checkSafety(bakery).verdict === "rescue_now");

// --- matcher ---
const londonMatch = matchReceivers(london, checkSafety(london));
check("London matcher picks a receiver that fits", !!londonMatch.top && londonMatch.top.city === "London" && londonMatch.top.capacityServings >= 40);
const delhiMatch = matchReceivers(delhi, checkSafety(delhi));
check("Delhi matcher varies by city + veg fit", !!delhiMatch.top && delhiMatch.top.city === "Delhi" && delhiMatch.top.accepts.includes("veg") && delhiMatch.top.capacityServings >= 80);
const nyMatch = matchReceivers(bakery, checkSafety(bakery));
check("New York bakery matcher", !!nyMatch.top && nyMatch.top.city === "New York" && nyMatch.top.capacityServings >= 60);
const unknown = parseDonation("Restaurant in Paris has 25 servings of soup cooked 1 hour ago");
const unknownMatch = matchReceivers(unknown, checkSafety(unknown));
check("unknown city generic plan", unknown.city === "Paris" && !!unknownMatch.genericPlan && unknownMatch.genericPlan.searchTerms.length >= 3);
const unsafeMatch = matchReceivers(parseDonation("Canteen in Sydney has 50 servings of chicken curry cooked 6 hours ago"), { verdict: "not_safe" });
check("not_safe => no receiver matched", unsafeMatch.top === null && unsafeMatch.matches.length === 0);

// --- end to end + trace order ---
const runtime = createRuntime({ network, frontMan: "food_bridge", handlers: createHandlers() });
const e2e = await runtime.run("Restaurant in London has 40 servings of pasta cooked 2 hours ago, pickup by 9 pm");
check("e2e verdict rescue_now (2h boundary)", e2e.verdict === "rescue_now");
check("e2e trace order all 5 agents",
  JSON.stringify(e2e.trace.map((e) => e.agent)) ===
  JSON.stringify(["food_bridge", "donation_reader", "safety_checker", "receiver_matcher", "pickup_planner"]));
check("e2e message draft + impact", e2e.plan.messageDraft.includes("40 servings") && e2e.plan.impact.mealsRescued === 40 && e2e.plan.impact.kgCo2eSaved > 0);
const e2eUnsafe = await runtime.run("Canteen in Sydney has 50 servings of chicken curry cooked 6 hours ago, left at room temperature");
check("e2e unsafe: no message draft, compost plan", e2eUnsafe.verdict === "not_safe" && e2eUnsafe.plan.messageDraft === null && e2eUnsafe.plan.impact.mealsRescued === 0);
const e2eOverride = await runtime.run("Some leftover food", { servings: 15, city: "Toronto", hoursSinceCooked: 1, refrigerated: "yes" });
check("overrides respected", e2eOverride.donation.servings === 15 && e2eOverride.donation.city === "Toronto" && e2eOverride.verdict === "rescue_now");

// --- bounds + undeclared delegation ---
const rogueHandlers = { ...createHandlers(), food_bridge: async (_i, ctx) => ctx.delegate("food_bridge", {}) };
check("undeclared delegation blocked", await (async () => {
  try { await createRuntime({ network, frontMan: "food_bridge", handlers: rogueHandlers }).run("x"); return false; }
  catch (e) { return /may not delegate/.test(e.message); }
})());
check("invocation bound enforced", await (async () => {
  try { await createRuntime({ network, frontMan: "food_bridge", handlers: createHandlers(), limits: { maxInvocations: 2 } }).run("Restaurant in London has 40 servings of pasta cooked 2 hours ago"); return false; }
  catch (e) { return /bound exceeded/.test(e.message); }
})());

// --- BYOK failure fallback + key secrecy ---
const SECRET = "sk-test-secret-do-not-leak";
const byokRuntime = createRuntime({
  network, frontMan: "food_bridge", handlers: createHandlers(),
  byok: { endpoint: "https://example.invalid/v1", model: "test-model", apiKey: SECRET },
  fetchFn: async () => { throw new Error("network down"); },
});
const byokResult = await byokRuntime.run("Restaurant in London has 40 servings of pasta cooked 2 hours ago");
check("BYOK failure falls back to deterministic answer", byokResult.verdict === "rescue_now" && byokResult.byokSummary === null);
check("BYOK key absent from trace and result", !JSON.stringify(byokResult).includes(SECRET));

// --- peer load / validate / consent ---
const files = { "agent-manifest.json": manifest, "foodbridge-network.json": network };
const mockFetch = async (url) => {
  const name = Object.keys(files).find((k) => String(url).endsWith(k));
  return name ? { ok: true, status: 200, json: async () => files[name] } : { ok: false, status: 404, json: async () => ({}) };
};
const peer = await loadPeerNetwork("https://peer.example/agent-manifest.json", {
  fetchFn: mockFetch, currentOrigin: "https://foodbridge.example/", onConsent: async () => true,
});
check("peer load + validate with consent", peer.entry.front_man === "food_bridge" && peer.network.tools.length === 5);
check("peer consent refusal blocks load", await (async () => {
  try {
    await loadPeerNetwork("https://peer.example/agent-manifest.json", {
      fetchFn: mockFetch, currentOrigin: "https://foodbridge.example/", onConsent: async () => false,
    });
    return false;
  } catch (e) { return /did not approve/.test(e.message); }
})());
const peerRun = await createRuntime({ network: peer.network, frontMan: peer.entry.front_man, handlers: createHandlers() })
  .run("Bakery in New York: 60 bread rolls baked this morning, still packaged");
check("peer network runs locally", peerRun.verdict === "rescue_now" && peerRun.match.top.city === "New York");

// --- local HTTP asset check ---
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".md": "text/markdown" };
const server = createServer(async (req, res) => {
  try {
    const name = req.url === "/" ? "index.html" : decodeURIComponent(req.url.slice(1));
    const body = await readFile(path.join(here, name));
    res.writeHead(200, { "Content-Type": MIME[path.extname(name)] || "text/plain" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const assets = ["index.html", "styles.css", "runtime.js", "agents.js", "app.js", "data.js",
  "agent-manifest.json", "foodbridge-network.json", "links.json", "vercel.json", "README.md"];
let assetsOk = true;
for (const a of assets) {
  const res = await fetch(`${base}/${a}`);
  if (!res.ok) { assetsOk = false; console.log(`  asset failed: ${a} HTTP ${res.status}`); }
}
server.close();
check(`local HTTP: ${assets.length} assets serve 200`, assetsOk);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
