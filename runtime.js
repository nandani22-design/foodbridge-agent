// FoodBridge Agent — browser runtime for the Worldwide Agentic Web MVP Profile 0.3.
//
// The runtime is deliberately small and data-driven:
//  - it parses and validates a published agent network (data-only JSON),
//  - runs the front agent, which may delegate ONLY to sub-agents declared
//    in its own `tools` list,
//  - bounds execution (invocations / depth / time),
//  - traces every invocation (inputs and outputs, never credentials),
//  - can load a peer site's published network after visitor consent,
//  - optionally uses a visitor-supplied OpenAI-compatible router (BYOK)
//    to compose the final answer, with a safe deterministic fallback.
//
// Specialist agents are deterministic in-browser handlers registered by
// app.js, so the demo works with no API key at all.

export const DEFAULT_LIMITS = { maxInvocations: 8, maxDepth: 3, timeoutMs: 15000 };

function fail(message) {
  const err = new Error(message);
  err.name = "NetworkValidationError";
  return err;
}

/** Validate a resolved network definition. Throws NetworkValidationError. */
export function validateNetwork(network, frontMan) {
  if (!network || typeof network !== "object") throw fail("Network definition must be a JSON object.");
  if (!network.metadata || typeof network.metadata.description !== "string" || !network.metadata.description.trim())
    throw fail("Network metadata.description is required.");
  if (!Array.isArray(network.tools) || network.tools.length === 0)
    throw fail("Network tools[] must be a non-empty array of agents.");

  const names = new Set();
  for (const agent of network.tools) {
    if (!agent || typeof agent.name !== "string" || !agent.name.trim())
      throw fail("Every agent needs a non-empty name.");
    if (names.has(agent.name)) throw fail(`Duplicate agent name: ${agent.name}`);
    names.add(agent.name);
    if (!agent.function || typeof agent.function.description !== "string" || !agent.function.description.trim())
      throw fail(`Agent ${agent.name} needs function.description.`);
    if (agent.tools !== undefined && !Array.isArray(agent.tools))
      throw fail(`Agent ${agent.name}: tools must be an array.`);
  }
  for (const agent of network.tools) {
    for (const ref of agent.tools || []) {
      if (typeof ref !== "string") throw fail(`Agent ${agent.name}: tool references must be strings in this profile.`);
      if (!names.has(ref)) throw fail(`Agent ${agent.name} references unknown agent: ${ref}`);
      if (ref === agent.name) throw fail(`Agent ${agent.name} cannot delegate to itself.`);
    }
  }
  const front = frontMan || network.metadata.front_man;
  if (!front || !names.has(front)) throw fail(`Front agent "${front}" is not defined in the network.`);
  return { frontMan: front, agentNames: [...names] };
}

/** Validate the manifest fields this runtime relies on. */
export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object") throw fail("Manifest must be a JSON object.");
  if (!Array.isArray(manifest.networks) || manifest.networks.length === 0)
    throw fail("Manifest networks[] must be a non-empty array.");
  for (const net of manifest.networks) {
    if (!net.name || !net.front_man || !net.hocon)
      throw fail("Each manifest network needs name, front_man and hocon (network definition location).");
  }
  return manifest.networks[0];
}

function summarise(value) {
  if (value === null || value === undefined) return String(value);
  if (typeof value === "string") return value.length > 220 ? value.slice(0, 220) + "…" : value;
  try {
    const text = JSON.stringify(value);
    return text.length > 320 ? text.slice(0, 320) + "…" : text;
  } catch {
    return String(value);
  }
}

/**
 * Create a runtime bound to one published network.
 * handlers: { [agentName]: async (input, ctx) => output }
 * ctx.delegate(name, input) enforces the declared delegation graph.
 */
export function createRuntime({ network, frontMan, handlers, limits = {}, byok = null, fetchFn = null }) {
  const { frontMan: front } = validateNetwork(network, frontMan);
  const byName = new Map(network.tools.map((a) => [a.name, a]));
  const lim = { ...DEFAULT_LIMITS, ...limits };
  const doFetch = fetchFn || (typeof fetch !== "undefined" ? fetch : null);

  async function run(query, overrides = {}) {
    const trace = [];
    const started = Date.now();
    let invocations = 0;

    async function invoke(name, input, depth, caller) {
      if (depth > lim.maxDepth) throw new Error(`Execution bound exceeded: depth > ${lim.maxDepth}.`);
      if (invocations >= lim.maxInvocations)
        throw new Error(`Execution bound exceeded: more than ${lim.maxInvocations} agent invocations.`);
      if (Date.now() - started > lim.timeoutMs) throw new Error("Execution bound exceeded: time limit.");
      const handler = handlers[name];
      if (typeof handler !== "function") throw new Error(`No in-browser handler registered for agent: ${name}`);
      invocations += 1;
      const entry = {
        step: invocations,
        agent: name,
        caller: caller || "visitor",
        depth,
        input: summarise(input),
        status: "running",
      };
      trace.push(entry);
      const ctx = {
        query,
        overrides,
        trace,
        delegate: async (childName, childInput) => {
          const declared = byName.get(name).tools || [];
          if (!declared.includes(childName))
            throw new Error(`Agent ${name} may not delegate to ${childName}: not declared in its tools list.`);
          return invoke(childName, childInput, depth + 1, name);
        },
      };
      try {
        const output = await handler(input, ctx);
        entry.status = "ok";
        entry.output = summarise(output?.summary ?? output);
        return output;
      } catch (err) {
        entry.status = "error";
        entry.output = String(err?.message || err);
        throw err;
      }
    }

    const result = await invoke(front, { query, overrides }, 0, null);

    // Optional BYOK composition. The key is used only for this request to
    // the visitor's own endpoint and is never written into the trace.
    if (byok && byok.endpoint && byok.apiKey && byok.model && doFetch) {
      const entry = {
        step: trace.length + 1,
        agent: "byok_router",
        caller: front,
        depth: 1,
        input: "Compose final answer from specialist results (visitor-supplied router).",
        status: "running",
      };
      trace.push(entry);
      try {
        const base = String(byok.endpoint).replace(/\/+$/, "");
        const res = await doFetch(`${base}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${byok.apiKey}` },
          body: JSON.stringify({
            model: byok.model,
            messages: [
              { role: "system", content: "You are FoodBridge Agent. Rewrite the food-rescue verdict and pickup plan summary in a warm, clear tone in under 120 words. Do not change the safety verdict, receiver, or times." },
              { role: "user", content: result.summary || JSON.stringify(result).slice(0, 3000) },
            ],
          }),
        });
        if (!res.ok) throw new Error(`Router returned HTTP ${res.status}.`);
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (!text) throw new Error("Router returned no message content.");
        result.byokSummary = text.trim();
        entry.status = "ok";
        entry.output = "Final answer composed with the visitor's router.";
      } catch (err) {
        entry.status = "fallback";
        entry.output = `BYOK unavailable (${String(err?.message || err)}); deterministic answer kept.`;
        result.byokSummary = null;
      }
    }

    return { ...result, trace, invocations, frontMan: front };
  }

  return { run, frontMan: front, network, limits: lim };
}

/**
 * Load a peer agent site's published network.
 * Cross-origin manifests require explicit visitor consent via onConsent(url).
 * No credential is ever sent to the peer: only plain GETs of public files.
 */
export async function loadPeerNetwork(manifestUrl, { fetchFn = null, onConsent = null, currentOrigin = null } = {}) {
  const doFetch = fetchFn || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) throw new Error("No fetch implementation available.");
  const url = new URL(manifestUrl, currentOrigin || undefined);
  const here = currentOrigin ? new URL(currentOrigin).origin : null;
  if (here && url.origin !== here) {
    const approved = onConsent ? await onConsent(url.href) : false;
    if (!approved) throw new Error("Visitor did not approve contacting the peer origin.");
  }
  const manifestRes = await doFetch(url.href);
  if (!manifestRes.ok) throw new Error(`Manifest fetch failed: HTTP ${manifestRes.status}.`);
  const manifest = await manifestRes.json();
  const entry = validateManifest(manifest);
  const networkUrl = new URL(entry.hocon, url.href);
  const networkRes = await doFetch(networkUrl.href);
  if (!networkRes.ok) throw new Error(`Network definition fetch failed: HTTP ${networkRes.status}.`);
  const network = await networkRes.json();
  validateNetwork(network, entry.front_man);
  return { manifest, entry, network, manifestUrl: url.href, networkUrl: networkUrl.href };
}
