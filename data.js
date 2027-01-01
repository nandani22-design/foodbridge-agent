// FoodBridge Agent — embedded data.
// The partner directory below is SAMPLE / DEMO data: invented receiver
// names used to demonstrate matching. A real deployment would load a
// verified local directory (food banks, community fridges, shelters).

export const SAMPLE_DIRECTORY = [
  // London, United Kingdom
  { name: "Camden Community Fridge (sample)", type: "community fridge", city: "London", country: "United Kingdom", capacityServings: 50, accepts: ["veg", "vegan", "bakery", "produce"], distanceKm: 2.1, openUntil: "23:00" },
  { name: "Central London Food Bank (sample)", type: "food bank", city: "London", country: "United Kingdom", capacityServings: 200, accepts: ["all"], distanceKm: 5.4, openUntil: "20:00" },
  { name: "Night Shelter Kitchen (sample)", type: "shelter kitchen", city: "London", country: "United Kingdom", capacityServings: 30, accepts: ["all"], distanceKm: 1.2, openUntil: "23:30" },
  // New York, United States
  { name: "Brooklyn Community Fridge (sample)", type: "community fridge", city: "New York", country: "United States", capacityServings: 60, accepts: ["veg", "vegan", "bakery", "produce"], distanceKm: 3.0, openUntil: "22:00" },
  { name: "City Harvest Partner Pantry (sample)", type: "food bank", city: "New York", country: "United States", capacityServings: 300, accepts: ["all"], distanceKm: 6.8, openUntil: "19:00" },
  { name: "Downtown Shelter Meals (sample)", type: "shelter kitchen", city: "New York", country: "United States", capacityServings: 80, accepts: ["all"], distanceKm: 2.4, openUntil: "23:00" },
  // Delhi, India
  { name: "Delhi Community Kitchen (sample)", type: "community kitchen", city: "Delhi", country: "India", capacityServings: 120, accepts: ["veg", "vegan"], distanceKm: 3.2, openUntil: "23:00" },
  { name: "Old Delhi Food Bank (sample)", type: "food bank", city: "Delhi", country: "India", capacityServings: 250, accepts: ["all"], distanceKm: 7.5, openUntil: "21:00" },
  { name: "Night Shelter Rasoi (sample)", type: "shelter kitchen", city: "Delhi", country: "India", capacityServings: 60, accepts: ["veg", "vegan"], distanceKm: 1.8, openUntil: "23:30" },
  // Nairobi, Kenya
  { name: "Nairobi Community Fridge (sample)", type: "community fridge", city: "Nairobi", country: "Kenya", capacityServings: 45, accepts: ["veg", "vegan", "bakery", "produce"], distanceKm: 2.6, openUntil: "21:00" },
  { name: "East Africa Food Bank Partner (sample)", type: "food bank", city: "Nairobi", country: "Kenya", capacityServings: 220, accepts: ["all"], distanceKm: 8.1, openUntil: "18:00" },
  { name: "Hope Shelter Kitchen (sample)", type: "shelter kitchen", city: "Nairobi", country: "Kenya", capacityServings: 70, accepts: ["all"], distanceKm: 4.0, openUntil: "22:30" },
  // Sydney, Australia
  { name: "Inner West Community Fridge (sample)", type: "community fridge", city: "Sydney", country: "Australia", capacityServings: 40, accepts: ["veg", "vegan", "bakery", "produce"], distanceKm: 1.9, openUntil: "22:00" },
  { name: "Sydney Food Relief Hub (sample)", type: "food bank", city: "Sydney", country: "Australia", capacityServings: 260, accepts: ["all"], distanceKm: 6.2, openUntil: "19:30" },
  { name: "Harbour Shelter Meals (sample)", type: "shelter kitchen", city: "Sydney", country: "Australia", capacityServings: 90, accepts: ["all"], distanceKm: 3.7, openUntil: "23:00" },
  // Toronto, Canada
  { name: "Toronto Community Fridge (sample)", type: "community fridge", city: "Toronto", country: "Canada", capacityServings: 55, accepts: ["veg", "vegan", "bakery", "produce"], distanceKm: 2.3, openUntil: "23:00" },
  { name: "GTA Food Bank Partner (sample)", type: "food bank", city: "Toronto", country: "Canada", capacityServings: 280, accepts: ["all"], distanceKm: 7.0, openUntil: "20:00" },
  { name: "Downtown Shelter Kitchen (sample)", type: "shelter kitchen", city: "Toronto", country: "Canada", capacityServings: 75, accepts: ["all"], distanceKm: 1.5, openUntil: "23:30" },
];

export const KNOWN_CITIES = [
  "London", "New York", "Delhi", "Nairobi", "Sydney", "Toronto",
  "Mumbai", "Bengaluru", "Bangalore", "Chennai", "Kolkata", "Hyderabad",
  "Pune", "Jaipur", "Lucknow", "Paris", "Berlin", "Madrid", "Rome",
  "Amsterdam", "Dublin", "Los Angeles", "Chicago", "Houston", "Seattle",
  "San Francisco", "Boston", "Vancouver", "Montreal", "Melbourne",
  "Auckland", "Singapore", "Tokyo", "Seoul", "Bangkok", "Jakarta",
  "Manila", "Dhaka", "Karachi", "Lahore", "Kathmandu", "Colombo",
  "Cairo", "Lagos", "Accra", "Johannesburg", "Cape Town", "Dubai",
  "Mexico City", "São Paulo", "Sao Paulo", "Buenos Aires", "Lima",
];

export const CITY_ALIASES = {
  nyc: "New York", "new york city": "New York", bangalore: "Bengaluru",
  "new delhi": "Delhi", dilli: "Delhi", bombay: "Mumbai",
};

// Conservative, widely used food-safety windows (USDA-style 2-hour rule).
export const SAFETY_RULES = {
  roomTempRescueHours: 2,     // cooked food at room temperature
  roomTempUrgentHours: 4,     // beyond this unrefrigerated: do not donate
  refrigeratedRescueHours: 24,
  refrigeratedUrgentHours: 72,
  hotHoldingMinCelsius: 60,
  coldHoldingMaxCelsius: 5,
  disclaimer:
    "This is a conservative guide, not a guarantee. Always follow your local food-safety rules and the receiving organisation's policy; when in doubt, do not donate.",
};

// Rough impact factors, stated so the estimate is transparent.
export const IMPACT_FACTORS = {
  kgPerServing: 0.45,
  kgCo2ePerKgFood: 2.5,   // rough average footprint of wasted food
  litresWaterPerKgFood: 1000, // rough embedded-water average
  note: "Estimate only: assumes 0.45 kg per serving, 2.5 kg CO2e and 1,000 litres of embedded water per kg of food rescued.",
};

export const FOOD_KEYWORDS = [
  "pasta", "bread rolls", "bread", "rolls", "rice", "biryani", "dal",
  "curry", "sabzi", "roti", "naan", "pizza", "sandwich", "sandwiches",
  "salad", "soup", "cake", "pastries", "pastry", "muffins", "fruit",
  "vegetables", "chicken", "meat", "fish", "seafood", "eggs", "egg",
  "paneer", "noodles", "burger", "burgers", "tacos", "stew", "khana",
  "food", "meals", "leftovers",
];
