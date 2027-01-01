// FoodBridge Agent — deterministic specialist handlers.
// No API key needed: parsing, safety rules, matching and planning run
// entirely in the browser. English and Hinglish input are supported.

import { SAMPLE_DIRECTORY, KNOWN_CITIES, CITY_ALIASES, SAFETY_RULES, IMPACT_FACTORS, FOOD_KEYWORDS } from "./data.js";

const has = (text, words) => words.some((w) => text.includes(w));

export function parseDonation(rawText, overrides = {}) {
  const text = String(rawText || "");
  const t = " " + text.toLowerCase() + " ";

  // --- servings ---
  let servings = null;
  const servingMatch =
    t.match(/(\d+)\s*(?:servings?|portions?|meals?|plates?|people|persons?|logo|logon|aadmi|guests?)/) ||
    t.match(/(?:for|serve[sd]?)\s+(\d+)\s*(?:people|persons?)?/) ||
    t.match(/(\d+)\s+(?:bread\s+)?(?:rolls?|sandwiches|burgers|muffins|pastries)/);
  if (servingMatch) servings = parseInt(servingMatch[1], 10);

  // --- hours since cooked ---
  let hoursSinceCooked = null;
  const hourMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|ghante|ghanta|ghnte)/);
  const minMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|minute)/);
  if (hourMatch) hoursSinceCooked = parseFloat(hourMatch[1]);
  else if (minMatch) hoursSinceCooked = parseFloat(minMatch[1]) / 60;
  else if (has(t, ["aadha ghanta", "half an hour", "half hour"])) hoursSinceCooked = 0.5;
  else if (has(t, ["just cooked", "freshly cooked", "abhi bana", "abhi banaya", "just baked", "freshly baked"])) hoursSinceCooked = 0.25;
  else if (has(t, ["this morning", "subah bana", "subah banaya", "baked this morning"])) hoursSinceCooked = 5;
  else if (has(t, ["yesterday", "kal ka", "kal banaya", "last night", "kal raat"])) hoursSinceCooked = 24;

  // --- city ---
  let city = null;
  for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
    if (t.includes(" " + alias) || t.includes(alias + " ")) { city = canonical; break; }
  }
  if (!city) {
    for (const known of KNOWN_CITIES) {
      if (t.includes(known.toLowerCase())) { city = known === "Bangalore" ? "Bengaluru" : known; break; }
    }
  }
  if (!city) {
    const inMatch = text.match(/\bin\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)\b/);
    if (inMatch && !/^(The|This|That|My|Our|A|An)$/.test(inMatch[1])) city = inMatch[1];
  }

  // --- diet & category ---
  const isRaw = has(t, ["raw chicken", "raw meat", "raw fish", "raw seafood", "uncooked chicken", "uncooked meat", "kaccha chicken", "kaccha meat"]);
  let diet = "unknown";
  if (has(t, ["vegan"])) diet = "vegan";
  else if (has(t, ["non-veg", "non veg", "chicken", "mutton", "meat", "fish", "seafood", "beef", "pork", "prawn"])) diet = "non-veg";
  else if (has(t, ["vegetarian", " veg ", "veg khana", "shakahari", "paneer", "dal", "sabzi"])) diet = "veg";

  let category = "cooked";
  if (isRaw) category = "raw";
  else if (has(t, ["bread", "rolls", "cake", "pastries", "pastry", "muffins", "bakery", "baked"])) category = "bakery";
  else if (has(t, ["fruit", "vegetables", "produce", "salad"])) category = "produce";

  const items = FOOD_KEYWORDS.filter((k) => t.includes(k));
  const refrigerated = has(t, ["refrigerated", "in the fridge", "fridge me", "fridge mein", "refrigerator", "chilled", "cold storage"]);
  const keptHot = has(t, ["kept hot", "hot holding", "garam rakha", "above 60", "over 60", "bain-marie", "bain marie"]);
  const roomTemperature = has(t, ["room temperature", "bahar rakha", "bahar pada", "on the counter", "left out"]);
  const packaged = has(t, ["packaged", "packed", "sealed", "in boxes", "box me", "pack kar"]);
  const plateLeftovers = has(t, ["plate leftovers", "already served", "served plates", "jhootha", "plates se", "half-eaten", "half eaten"]);
  const babyFood = has(t, ["baby food", "infant formula", "baby formula"]);
  const unpasteurized = has(t, ["unpasteurized", "unpasteurised", "raw milk"]);

  const allergens = [];
  if (has(t, ["peanut", "nuts", "almond", "cashew"])) allergens.push("nuts");
  if (has(t, ["gluten", "wheat", "bread", "pasta", "roti", "naan", "cake"])) allergens.push("gluten");
  if (has(t, ["milk", "cheese", "paneer", "butter", "cream", "dairy"])) allergens.push("dairy");
  if (has(t, ["egg", "eggs"])) allergens.push("egg");
  if (has(t, ["soy", "soya"])) allergens.push("soy");
  if (has(t, ["prawn", "shrimp", "shellfish"])) allergens.push("shellfish");

  // --- pickup deadline ---
  let pickupDeadline = null;
  const deadlineMatch =
    t.match(/(?:pickup by|pick up by|collect by|by)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/) ||
    t.match(/(\d{1,2})\s*(?:baje tak|baje)/);
  if (deadlineMatch) pickupDeadline = deadlineMatch[1].trim();

  let source = "donor";
  if (has(t, ["restaurant"])) source = "restaurant";
  else if (has(t, ["shaadi", "wedding", "marriage"])) source = "wedding";
  else if (has(t, ["bakery"])) source = "bakery";
  else if (has(t, ["hostel", "dorm"])) source = "hostel";
  else if (has(t, ["canteen", "cafeteria"])) source = "canteen";
  else if (has(t, ["hotel"])) source = "hotel";
  else if (has(t, ["event", "party", "function"])) source = "event";
  else if (has(t, ["cafe", "café"])) source = "cafe";

  const donation = {
    rawText: text, servings, hoursSinceCooked, city, diet, category,
    items: [...new Set(items)], refrigerated, keptHot, roomTemperature,
    packaged, plateLeftovers, babyFood, unpasteurized, allergens,
    pickupDeadline, source,
  };

  // UI overrides win over parsed values.
  if (overrides.servings) donation.servings = Number(overrides.servings);
  if (overrides.city) donation.city = String(overrides.city).trim();
  if (overrides.hoursSinceCooked !== undefined && overrides.hoursSinceCooked !== "" && overrides.hoursSinceCooked !== null)
    donation.hoursSinceCooked = Number(overrides.hoursSinceCooked);
  if (overrides.refrigerated === "yes") donation.refrigerated = true;
  if (overrides.refrigerated === "no") donation.refrigerated = false;
  if (!donation.servings) donation.servings = 20;

  donation.summary =
    `${donation.servings} servings (${donation.diet}, ${donation.category})` +
    (donation.city ? ` in ${donation.city}` : "") +
    (donation.hoursSinceCooked !== null ? `, cooked ${donation.hoursSinceCooked}h ago` : ", cooking time unknown") +
    (donation.refrigerated ? ", refrigerated" : donation.keptHot ? ", kept hot" : "") +
    `, from a ${donation.source}.`;
  return donation;
}

export function checkSafety(d) {
  const reasons = [];
  const actions = [];
  let verdict = "rescue_now";
  const h = d.hoursSinceCooked;

  const block = (reason) => { verdict = "not_safe"; reasons.push(reason); };

  if (d.category === "raw") block("Raw meat/seafood must not be donated through this route — it needs a verified cold chain and a receiver equipped for raw protein.");
  if (d.plateLeftovers) block("Food already served on plates cannot be donated (cross-contamination risk). Only untouched, unserved food can be rescued.");
  if (d.babyFood) block("Baby food / infant formula must not be redistributed through general food rescue.");
  if (d.unpasteurized) block("Unpasteurized dairy carries a high bacterial risk and should not be donated.");

  if (verdict !== "not_safe") {
    if (d.category === "bakery" || d.category === "produce") {
      if (h !== null && h > 48) { verdict = "urgent"; reasons.push("Bakery/produce older than ~48 hours: donate only if it still looks and smells fresh and the receiver agrees."); }
      else reasons.push(d.packaged ? "Packaged bakery/produce is shelf-stable for a short window — safe to rescue today." : "Bakery/produce is lower risk; rescue today while it is fresh.");
    } else if (d.refrigerated) {
      if (h === null) { verdict = "urgent"; reasons.push("Refrigerated, but cooking time is unknown — confirm when it was cooked before donating."); }
      else if (h <= SAFETY_RULES.refrigeratedRescueHours) reasons.push(`Refrigerated and cooked ${h}h ago — inside the safe window. Keep it cold (below ${SAFETY_RULES.coldHoldingMaxCelsius}°C) during transport.`);
      else if (h <= SAFETY_RULES.refrigeratedUrgentHours) { verdict = "urgent"; reasons.push(`Refrigerated for ${h}h — use today, reheat thoroughly once, and tell the receiver the cooking time.`); }
      else block(`Cooked ${h}h ago even refrigerated is beyond the safe donation window.`);
    } else if (d.keptHot) {
      if (h !== null && h > SAFETY_RULES.roomTempUrgentHours) { verdict = "urgent"; reasons.push(`Kept hot above ${SAFETY_RULES.hotHoldingMinCelsius}°C for ${h}h — donate only if temperature was maintained continuously; quality drops fast.`); }
      else reasons.push(`Kept hot above ${SAFETY_RULES.hotHoldingMinCelsius}°C — safe to rescue; keep it hot during transport.`);
    } else {
      // Room temperature (or unknown storage) cooked food.
      if (h === null) { verdict = "urgent"; reasons.push("Cooking time unknown — treat as urgent and confirm the time before anyone eats it."); }
      else if (h <= SAFETY_RULES.roomTempRescueHours) reasons.push(`Cooked ${h}h ago — inside the ${SAFETY_RULES.roomTempRescueHours}-hour room-temperature window. Rescue now.`);
      else if (h <= SAFETY_RULES.roomTempUrgentHours) {
        verdict = "urgent";
        reasons.push(`Cooked ${h}h ago at room temperature — in the ${SAFETY_RULES.roomTempRescueHours}–${SAFETY_RULES.roomTempUrgentHours}h danger window. Donate only if it was kept hot (above ${SAFETY_RULES.hotHoldingMinCelsius}°C) or promptly refrigerated, the receiver can reheat and serve immediately, and local rules allow it.`);
      } else block(`Cooked ${h}h ago and left unrefrigerated — beyond the ${SAFETY_RULES.roomTempUrgentHours}-hour safety limit. Do not donate.`);
    }
  }

  if (d.allergens.length) {
    reasons.push(`Allergens mentioned/detected: ${d.allergens.join(", ")} — label them clearly.`);
  } else if (verdict !== "not_safe") {
    reasons.push("Allergens not stated — ask the cook and label the food before handover.");
  }

  if (verdict === "not_safe") actions.push("Do not contact receivers with this food.", "Compost it if your city collects food waste, otherwise dispose of it sealed.", "Next time, call a receiver as soon as surplus is expected — early calls save food.");
  else if (verdict === "urgent") actions.push("Call the receiver now and state the cooking time honestly.", "Reheat guidance: bring food to a rolling boil / steaming hot throughout, once only.");
  else actions.push("Contact the matched receiver now while the food is at its best.");

  const label = { rescue_now: "Rescue now", urgent: "Urgent — act fast", not_safe: "Not safe to donate" }[verdict];
  return { verdict, label, reasons, actions, disclaimer: SAFETY_RULES.disclaimer, summary: `${label}: ${reasons[0] || ""}` };
}

function dietFits(receiver, d) {
  if (receiver.accepts.includes("all")) return true;
  if (d.category === "bakery" && receiver.accepts.includes("bakery")) return true;
  if (d.category === "produce" && receiver.accepts.includes("produce")) return true;
  if (d.diet === "vegan") return receiver.accepts.includes("vegan") || receiver.accepts.includes("veg");
  if (d.diet === "veg") return receiver.accepts.includes("veg") || receiver.accepts.includes("vegan");
  if (d.diet === "non-veg") return receiver.accepts.includes("non-veg");
  return true; // unknown diet: receiver confirms on the call
}

export function matchReceivers(d, safety) {
  if (safety.verdict === "not_safe") {
    return { matches: [], top: null, genericPlan: null, sampleData: true,
      summary: "No receiver matched — the food is not safe to donate." };
  }
  const cityMatches = d.city
    ? SAMPLE_DIRECTORY.filter((r) => r.city.toLowerCase() === d.city.toLowerCase())
    : [];

  if (!cityMatches.length) {
    const place = d.city || "your city";
    return {
      matches: [], top: null, sampleData: true,
      genericPlan: {
        city: place,
        searchTerms: [`food bank ${place}`, `community fridge ${place}`, `food rescue ${place}`, `shelter kitchen ${place}`, `surplus food donation ${place}`],
        askThem: [
          "How many servings can you take today, and by what time?",
          "Do you accept cooked food, or only packaged/unopened items?",
          "Can you pick up, or should we deliver? What address and contact?",
          "Any diet or allergen restrictions we must label?",
        ],
      },
      summary: `No sample partners listed for ${place} yet — generic receiver plan generated (search terms + questions to ask).`,
    };
  }

  const deadlineHour = d.pickupDeadline ? parseInt(d.pickupDeadline, 10) + (/pm/i.test(d.pickupDeadline) && parseInt(d.pickupDeadline, 10) < 12 ? 12 : 0) : null;
  const scored = cityMatches.map((r) => {
    let score = 0;
    const why = [];
    if (dietFits(r, d)) { score += 40; why.push(`accepts ${d.diet === "unknown" ? "this food (confirm diet on call)" : d.diet + " food"}`); }
    else why.push(`does not accept ${d.diet} food`);
    if (r.capacityServings >= d.servings) {
      score += 30 - Math.min(15, (r.capacityServings - d.servings) / 20);
      why.push(`capacity ${r.capacityServings} covers ${d.servings} servings`);
    } else {
      score += 10;
      why.push(`capacity ${r.capacityServings} is below ${d.servings} servings — split the donation`);
    }
    score += Math.max(0, 20 - r.distanceKm * 2);
    why.push(`${r.distanceKm} km away`);
    const closeHour = parseInt(r.openUntil, 10);
    if (deadlineHour !== null && closeHour < deadlineHour) { score -= 25; why.push(`closes ${r.openUntil}, before your ${d.pickupDeadline} deadline`); }
    else { score += Math.min(10, Math.max(0, closeHour - 18)); why.push(`open until ${r.openUntil}`); }
    return { ...r, score: Math.round(score), why };
  }).sort((a, b) => b.score - a.score);

  const top = scored[0];
  return {
    matches: scored, top, runnersUp: scored.slice(1), genericPlan: null, sampleData: true,
    summary: `Best match: ${top.name} (${top.type}, ${top.city}) — ${top.why.join("; ")}. Sample directory data.`,
  };
}

export function planPickup(d, safety, match) {
  const kg = d.servings * IMPACT_FACTORS.kgPerServing;
  const impact = {
    mealsRescued: safety.verdict === "not_safe" ? 0 : d.servings,
    kgFood: Math.round(kg * 10) / 10,
    kgCo2eSaved: Math.round(kg * IMPACT_FACTORS.kgCo2ePerKgFood * 10) / 10,
    litresWaterSaved: Math.round(kg * IMPACT_FACTORS.litresWaterPerKgFood),
    note: IMPACT_FACTORS.note,
  };

  if (safety.verdict === "not_safe") {
    return {
      timeline: [
        { when: "Now", step: "Do not offer this food to any receiver." },
        { when: "Today", step: "Compost if your city collects food waste; otherwise seal and dispose of it." },
        { when: "Next event", step: "Plan surplus early: message a receiver before the event ends so pickup happens inside the safe window." },
      ],
      checklist: ["Seal the food so animals cannot reach it", "Clean containers before reuse"],
      transportTips: [],
      messageDraft: null,
      impact,
      summary: "No pickup planned — food is not safe to donate. Compost/dispose guidance given.",
    };
  }

  const receiverName = match.top ? match.top.name : `a food bank / community fridge in ${d.city || "your city"}`;
  const timeline = [
    { when: "Now", step: `Message or call ${receiverName} and confirm they can take ${d.servings} servings.` },
    { when: "+15 min", step: "Pack into clean, sealed containers. Label each: dish, cooking time, allergens." },
    { when: "+30 min", step: d.refrigerated ? "Keep chilled below 5°C (ice packs / insulated box) and start transport." : "Keep hot food above 60°C in insulated boxes and start transport." },
    { when: d.pickupDeadline ? `By ${d.pickupDeadline}` : "Within 1 hour", step: "Hand over, share the cooking time and allergen list, and confirm how it will be reheated/served." },
  ];
  const checklist = [
    "Clean, food-grade, sealed containers (no open trays)",
    `Label: ${d.items.length ? d.items.slice(0, 4).join(", ") : "dish name"} + cooking time + allergens${d.allergens.length ? " (" + d.allergens.join(", ") + ")" : " (ask the cook)"}`,
    "Separate veg / non-veg and allergen items",
    "Serving spoons and napkins if you can spare them",
    "A contact number the receiver can call back",
  ];
  const transportTips = [
    "Shortest route first — every minute counts in the safety window.",
    d.refrigerated ? "Cold chain: ice packs around containers, keep below 5°C." : "Hot chain: insulated boxes, keep above 60°C; do not leave food in a hot car boot.",
    "Transport upright, away from chemicals or cleaning supplies.",
  ];
  const messageDraft =
    `Hello, we have surplus food to donate${d.city ? " in " + d.city : ""}: about ${d.servings} servings` +
    `${d.items.length ? " of " + d.items.slice(0, 4).join(", ") : ""} (${d.diet} food), cooked ${d.hoursSinceCooked !== null ? d.hoursSinceCooked + " hours ago" : "recently"}` +
    `${d.refrigerated ? ", kept refrigerated" : ""}${d.packaged ? ", packaged" : ""}. ` +
    `Allergens: ${d.allergens.length ? d.allergens.join(", ") : "to confirm"}. ` +
    `Pickup ${d.pickupDeadline ? "by " + d.pickupDeadline : "as soon as possible"} — can you take it, and can you pick up or should we deliver? Thank you!`;

  return {
    timeline, checklist, transportTips, messageDraft, impact,
    summary: `Pickup plan ready: ${impact.mealsRescued} meals, ~${impact.kgFood} kg food, ~${impact.kgCo2eSaved} kg CO2e saved (estimate). Message draft prepared for ${receiverName}.`,
  };
}

export function createHandlers() {
  return {
    food_bridge: async (input, ctx) => {
      const donation = await ctx.delegate("donation_reader", { query: input.query, overrides: input.overrides });
      const safety = await ctx.delegate("safety_checker", { donation });
      const match = await ctx.delegate("receiver_matcher", { donation, safety });
      const plan = await ctx.delegate("pickup_planner", { donation, safety, match });
      const summary =
        `${safety.label}. ${donation.summary} ${match.summary} ${plan.summary} ${safety.disclaimer}`;
      return { summary, verdict: safety.verdict, verdictLabel: safety.label, donation, safety, match, plan };
    },
    donation_reader: async (input) => parseDonation(input.query, input.overrides || {}),
    safety_checker: async (input) => checkSafety(input.donation),
    receiver_matcher: async (input) => matchReceivers(input.donation, input.safety),
    pickup_planner: async (input) => planPickup(input.donation, input.safety, input.match),
  };
}
