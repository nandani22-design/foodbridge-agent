// FoodBridge Agent — UI wiring only. Agent logic lives in agents.js,
// execution/validation/trace/BYOK/peer-loading in runtime.js.

import { createRuntime, loadPeerNetwork, validateManifest, validateNetwork } from "./runtime.js";
import { createHandlers } from "./agents.js";

const $ = (id) => document.getElementById(id);
const EXAMPLES = [
  "Restaurant in London has 40 servings of pasta cooked 2 hours ago, pickup by 9 pm",
  "Shaadi me 80 logo ka veg khana bacha hai, 1 ghante pehle bana tha, Delhi me hai",
  "Bakery in New York: 60 bread rolls baked this morning, still packaged",
  "Canteen in Sydney has 50 servings of chicken curry cooked 6 hours ago, left at room temperature",
];

let runtime = null;

function getByok() {
  try {
    const raw = localStorage.getItem("foodbridge-byok");
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

async function buildRuntime() {
  const [manifest, network] = await Promise.all([
    fetch("./agent-manifest.json").then((r) => r.json()),
    fetch("./foodbridge-network.json").then((r) => r.json()),
  ]);
  const entry = validateManifest(manifest);
  validateNetwork(network, entry.front_man);
  runtime = createRuntime({ network, frontMan: entry.front_man, handlers: createHandlers(), byok: getByok() });
}

function renderTrace(trace) {
  $("trace").innerHTML = trace.map((e) =>
    `<li><code>${e.agent}</code> (called by ${e.caller}, ${e.status})<br>` +
    `<span class="note">in: ${escapeHtml(e.input)}</span><br>` +
    `<span class="note">out: ${escapeHtml(e.output || "")}</span></li>`).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function render(result) {
  $("results").classList.remove("hidden");
  const v = $("verdict");
  v.className = "verdict " + result.verdict;
  v.textContent = { rescue_now: "✅ Rescue now", urgent: "⏰ Urgent — act fast", not_safe: "⛔ Not safe to donate" }[result.verdict];
  $("summary").textContent = result.summary;
  if (result.byokSummary) {
    $("byok-summary").classList.remove("hidden");
    $("byok-summary").textContent = result.byokSummary;
  } else $("byok-summary").classList.add("hidden");

  $("safety-reasons").innerHTML =
    result.safety.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("") +
    result.safety.actions.map((a) => `<li><strong>Do:</strong> ${escapeHtml(a)}</li>`).join("");

  const m = result.match;
  if (m.top) {
    $("match").innerHTML =
      `<div class="match-card"><strong>${escapeHtml(m.top.name)}</strong> — ${escapeHtml(m.top.type)}, ` +
      `${escapeHtml(m.top.city)}, ${escapeHtml(m.top.country)}<br>` +
      `Capacity ${m.top.capacityServings} servings · ${m.top.distanceKm} km · open until ${m.top.openUntil}<br>` +
      `<span class="note">Why: ${escapeHtml(m.top.why.join("; "))}. Sample directory data — a real deployment loads verified local partners.</span></div>` +
      (m.runnersUp?.length
        ? `<p class="note">Runners-up: ${m.runnersUp.map((r) => escapeHtml(r.name)).join(" · ")}</p>` : "");
  } else if (m.genericPlan) {
    $("match").innerHTML =
      `<p>No sample partners listed for <strong>${escapeHtml(m.genericPlan.city)}</strong> yet. Search:</p>` +
      `<ul>${m.genericPlan.searchTerms.map((s) => `<li><code>${escapeHtml(s)}</code></li>`).join("")}</ul>` +
      `<p>Ask them:</p><ul>${m.genericPlan.askThem.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`;
  } else {
    $("match").innerHTML = `<p>No receiver matched — this food must not be donated.</p>`;
  }

  $("timeline").innerHTML = result.plan.timeline
    .map((s) => `<li><strong>${escapeHtml(s.when)}</strong> — ${escapeHtml(s.step)}</li>`).join("");
  $("checklist").innerHTML = result.plan.checklist.map((c) => `<li>${escapeHtml(c)}</li>`).join("");
  $("transport-wrap").classList.toggle("hidden", !result.plan.transportTips.length);
  $("transport").innerHTML = result.plan.transportTips.map((c) => `<li>${escapeHtml(c)}</li>`).join("");

  $("message-wrap").classList.toggle("hidden", !result.plan.messageDraft);
  if (result.plan.messageDraft) $("message-draft").value = result.plan.messageDraft;

  const i = result.plan.impact;
  $("impact").textContent = i.mealsRescued
    ? `${i.mealsRescued} meals rescued · ~${i.kgFood} kg food · ~${i.kgCo2eSaved} kg CO2e saved · ~${i.litresWaterSaved.toLocaleString()} litres of embedded water saved. ${i.note}`
    : `No meals rescued this time. ${i.note}`;
  $("disclaimer").textContent = result.safety.disclaimer;
  renderTrace(result.trace);
}

async function run() {
  if (!runtime) await buildRuntime();
  const overrides = {
    servings: $("ov-servings").value || undefined,
    city: $("ov-city").value || undefined,
    hoursSinceCooked: $("ov-hours").value === "" ? undefined : Number($("ov-hours").value),
    refrigerated: $("ov-fridge").value || undefined,
  };
  const result = await runtime.run($("query").value, overrides);
  render(result);
  return result;
}

$("chips").innerHTML = EXAMPLES.map((e) => `<button type="button">${escapeHtml(e)}</button>`).join("");
[...$("chips").children].forEach((btn, idx) =>
  btn.addEventListener("click", () => { $("query").value = EXAMPLES[idx]; run(); }));
$("run").addEventListener("click", () => run().catch((e) => alert(e.message)));
$("copy-message").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("message-draft").value);
  $("copy-message").textContent = "Copied!";
  setTimeout(() => ($("copy-message").textContent = "Copy message"), 1500);
});

// Peer panel: load a published network (own or another site's, with consent)
// and run its front agent locally with this page's handlers.
$("peer-run").addEventListener("click", async () => {
  const out = $("peer-output");
  out.classList.remove("hidden");
  out.textContent = "Loading manifest…";
  try {
    const peer = await loadPeerNetwork($("peer-url").value, {
      currentOrigin: location.href,
      onConsent: async (url) => confirm(`Contact this peer origin to load its agent network?\n${url}`),
    });
    const peerRuntime = createRuntime({
      network: peer.network, frontMan: peer.entry.front_man, handlers: createHandlers(),
    });
    const result = await peerRuntime.run($("peer-query").value);
    out.textContent =
      `Loaded ${peer.entry.name} (front agent: ${peer.entry.front_man}) from ${peer.manifestUrl}\n` +
      `Network validated: ${peer.network.tools.map((a) => a.name).join(", ")}\n\n` +
      `${result.summary}\n\nTrace: ${result.trace.map((e) => e.agent).join(" → ")}`;
  } catch (err) {
    out.textContent = `Could not run peer network: ${err.message}`;
  }
});

// BYOK panel: key in localStorage only, never sent anywhere except the
// visitor's own endpoint (handled in runtime.js).
function refreshByokStatus() {
  const b = getByok();
  $("byok-status").textContent = b
    ? `Saved for endpoint ${b.endpoint} (model ${b.model}). Key stored only in this browser.`
    : "No key saved — deterministic mode.";
  if (b) { $("byok-endpoint").value = b.endpoint; $("byok-model").value = b.model; }
}
$("byok-save").addEventListener("click", async () => {
  const byok = { endpoint: $("byok-endpoint").value.trim(), model: $("byok-model").value.trim(), apiKey: $("byok-key").value.trim() };
  if (!byok.endpoint || !byok.model || !byok.apiKey) { alert("Fill endpoint, model and key."); return; }
  localStorage.setItem("foodbridge-byok", JSON.stringify(byok));
  $("byok-key").value = "";
  await buildRuntime();
  refreshByokStatus();
});
$("byok-clear").addEventListener("click", async () => {
  localStorage.removeItem("foodbridge-byok");
  await buildRuntime();
  refreshByokStatus();
});

refreshByokStatus();
run().catch((e) => { $("trace").innerHTML = `<li>${escapeHtml(e.message)}</li>`; });
