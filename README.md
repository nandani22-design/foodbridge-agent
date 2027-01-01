# FoodBridge Agent

An **open agentic website** for surplus-food rescue — in any country.
A wedding hall, restaurant, bakery, hostel, canteen or event describes its
leftover food in plain English or Hinglish; a published multi-agent network
checks whether the food is still safe, matches a receiver (food bank,
community fridge, shelter kitchen), and produces a pickup plan and a
ready-to-send message — before the food spoils.

Other agentic websites can call it too: a restaurant site, a venue, or a
food bank can load `agent-manifest.json`, resolve `foodbridge-network.json`,
validate it, and run the `food_bridge` front agent in their own visitor's
browser. No login, no API key, no server.

## The problem (global)

- The world wasted **1.05 billion tonnes of food in 2022**, about **20% of
  all food available to consumers** (UNEP Food Waste Index Report 2024,
  reported by *The Hindu*).
- India alone discards an estimated **78 million tonnes** of household food
  a year, even as over 20 crore Indians go to bed hungry (UNEP FWIR 2024 via
  *The Hindu*).
- A large share of event/restaurant surplus is thrown away not because
  nobody wants it, but because the safety window is short and finding a
  receiver in time is hard. FoodBridge compresses that decision into one
  question and a few seconds.

## The agent network

| Agent | Role |
|---|---|
| `food_bridge` | Front agent: understands the request, delegates, composes the verdict + plan |
| `donation_reader` | Parses English/Hinglish: servings, items, diet, hours since cooked, city, storage, packaging, allergens, deadline |
| `safety_checker` | Conservative verdict — **Rescue now / Urgent / Not safe to donate** — using the 2h/4h room-temperature rule, refrigeration and hot-holding windows, and hard blocks (raw meat, plate leftovers, baby food, unpasteurized dairy) |
| `receiver_matcher` | Scores receivers by capacity fit, diet match, distance and closing time; unknown cities get a generic receiver plan |
| `pickup_planner` | Timeline, packaging/labelling checklist, transport tips, impact estimate, message draft |

## Open Agentic Web spec conformance (MVP Profile 0.3)

- **Public conforming JSON**: `agent-manifest.json` (name, `front_man`,
  `hocon`, capabilities, sample queries, `llm_router`, closed `peer_policy`,
  linking exports, theme) and `foodbridge-network.json` (resolved, data-only,
  Neuro SAN-style: `metadata.description` + `tools[]` with
  name/function.description/parameters/instructions/tools). Both are served
  CORS-enabled (`vercel.json`).
- **Browser runtime**: `runtime.js` validates the network (rejects duplicate
  agents, unknown references, bad front agent), allows delegation only to
  declared sub-agents, bounds execution (8 invocations / depth 3 / 15s), and
  traces every invocation.
- **Interface for users and agents**: the ask panel for humans; the
  "call as agent" panel demonstrates loading a manifest, resolving and
  validating the network, and running the front agent locally. Cross-origin
  peer loading requires visitor consent; no credential is ever sent to a peer.
- **Optional LLM/key configuration**: BYOK panel for an OpenAI-compatible
  endpoint + model + key. The key lives in `localStorage` only, is sent only
  to the visitor's chosen endpoint, never appears in the trace or peer calls,
  and failure falls back safely to the deterministic answer.
- **Interacts with other agentic websites**: any site can publish or load
  this network; the peer panel proves the round-trip against the live files.

## Honest limits

- The receiver directory is **sample/demo data** (invented names across
  London, New York, Delhi, Nairobi, Sydney, Toronto), clearly labelled in
  the UI. A real deployment must load a verified local directory.
- Specialists are deterministic rule-based handlers, not a live LLM, unless
  the visitor brings their own key (BYOK). That is deliberate: the demo
  works for every judge with zero setup.
- Safety guidance is conservative and general (USDA-style 2-hour rule).
  It is not a guarantee — always follow local food-safety rules and the
  receiver's policy.
- Impact numbers are estimates with stated factors (0.45 kg/serving,
  2.5 kg CO2e/kg, 1,000 L embedded water/kg).
- Static bundle: no public MCP facade (that needs an application host);
  peer networks run on-page only when handlers exist for their agents.

## Run / deploy

Static site, no build step:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node test.mjs                 # headless test suite
```

Deploy the folder as-is to any static host (Vercel config included).
Include **all** files — especially `agents.js`, which the page imports.

## License

MIT — see `LICENSE`.
