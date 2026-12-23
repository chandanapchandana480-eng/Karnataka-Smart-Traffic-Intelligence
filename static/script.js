"use strict";

// India-only initial map view and panning limits.
const INDIA_BOUNDS = L.latLngBounds(
  [6.0, 67.0],
  [38.5, 99.0]
);

const map = L.map("map", {
  minZoom: 4,
  maxZoom: 18,
  maxBounds: INDIA_BOUNDS,
  maxBoundsViscosity: 1.0
}).fitBounds(INDIA_BOUNDS);

const baseLayer = L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  }
).addTo(map);

// State boundary layer
let stateLayer = null;

const stateColors = [
  "#f5d6a5", "#c8e6d0", "#cddff7", "#ead5f5",
  "#f4e6a5", "#b9e7e8", "#f3cbd4", "#d6e5b7",
  "#d8d1f7", "#f4d5b5", "#b9d8f0", "#f1d2e7"
];

function getStateName(feature) {
  const properties = feature.properties || {};
  return properties.NAME_1 ||
    properties.st_nm ||
    properties.name ||
    properties.NAME ||
    "Indian state";
}

function styleState(feature) {
  const name = getStateName(feature);
  let hash = 0;

  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }

  return {
    color: "#263548",
    weight: 2,
    opacity: 1,
    fillColor: stateColors[hash % stateColors.length],
    fillOpacity: 0.72
  };
}

function onEachState(feature, layer) {
  layer.bindTooltip(getStateName(feature), {
    sticky: true,
    direction: "auto"
  });
}

async function loadStateBoundaries() {
  const message = document.getElementById("message");

  // India state boundary GeoJSON source.
  const geoJsonUrl =
    "https://raw.githubusercontent.com/geohacker/india/master/state/india_state.geojson";

  try {
    const response = await fetch(geoJsonUrl);

    if (!response.ok) {
      throw new Error("Could not download state boundary data.");
    }

    const geojson = await response.json();

    stateLayer = L.geoJSON(geojson, {
      style: styleState,
      onEachFeature: onEachState
    }).addTo(map);

    // Keep the map framed to India after loading the boundaries.
    map.fitBounds(INDIA_BOUNDS);
    message.textContent = "India state boundaries loaded.";
  } catch (error) {
    console.error("State boundary loading error:", error);
    message.textContent =
      "Map loaded, but state boundaries could not be downloaded. Check your internet connection.";
  }
}

loadStateBoundaries();

// Route and marker layers
let routeLayer = null;
let startMarker = null;
let endMarker = null;
let nearbyLayer = L.layerGroup().addTo(map);
let trafficLayer = L.layerGroup();

const sourceInput = document.getElementById("source");
const destinationInput = document.getElementById("destination");
const messageBox = document.getElementById("message");
const distanceOutput = document.getElementById("distance");
const durationOutput = document.getElementById("duration");
const directionsList = document.getElementById("directions");
const nearbyList = document.getElementById("nearbyList");

function setMessage(message) {
  messageBox.textContent = message;
}

function clearRoute() {
  if (routeLayer) map.removeLayer(routeLayer);
  if (startMarker) map.removeLayer(startMarker);
  if (endMarker) map.removeLayer(endMarker);

  routeLayer = null;
  startMarker = null;
  endMarker = null;

  distanceOutput.textContent = "—";
  durationOutput.textContent = "—";
  directionsList.innerHTML = "<li>Your route steps will appear here.</li>";
}

function formatDuration(seconds) {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

// Convert a place name into latitude and longitude using Nominatim.
async function geocodePlace(placeName) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", `${placeName}, India`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "in");

  const response = await fetch(url.toString(), {
    headers: {
      "Accept": "application/json"
    }
  });

  if (!response.ok) {
    throw new Error("Place search service is unavailable.");
  }

  const results = await response.json();

  if (!results.length) {
    throw new Error(`Could not find "${placeName}" in India.`);
  }

  return {
    lat: Number(results[0].lat),
    lon: Number(results[0].lon),
    name: results[0].display_name
  };
}

async function findRoute() {
  const sourceText = sourceInput.value.trim();
  const destinationText = destinationInput.value.trim();

  if (!sourceText || !destinationText) {
    setMessage("Please enter both a starting point and destination.");
    return;
  }

  clearRoute();
  setMessage("Finding places and calculating the route...");
  document.getElementById("routeBtn").disabled = true;

  try {
    const [start, end] = await Promise.all([
      geocodePlace(sourceText),
      geocodePlace(destinationText)
    ]);

    const routeUrl =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${start.lon},${start.lat};${end.lon},${end.lat}` +
      `?overview=full&geometries=geojson&steps=true`;

    const response = await fetch(routeUrl);

    if (!response.ok) {
      throw new Error("Routing service is unavailable.");
    }

    const routeData = await response.json();

    if (routeData.code !== "Ok" || !routeData.routes.length) {
      throw new Error("No driving route was found for these places.");
    }

    const route = routeData.routes[0];
    const coordinates = route.geometry.coordinates.map(
      coordinate => [coordinate[1], coordinate[0]]
    );

    routeLayer = L.polyline(coordinates, {
      color: "#00b8ff",
      weight: 6,
      opacity: 0.95
    }).addTo(map);

    startMarker = L.marker([start.lat, start.lon])
      .addTo(map)
      .bindPopup(`<strong>Start</strong><br>${escapeHtml(sourceText)}`);

    endMarker = L.marker([end.lat, end.lon])
      .addTo(map)
      .bindPopup(`<strong>Destination</strong><br>${escapeHtml(destinationText)}`);

    map.fitBounds(routeLayer.getBounds(), { padding: [35, 35] });

    distanceOutput.textContent =
      `${(route.distance / 1000).toFixed(1)} km`;
    durationOutput.textContent = formatDuration(route.duration);

    showRouteSteps(route.legs);
    setMessage("Route found. Distance and time are estimates.");
  } catch (error) {
    console.error(error);
    setMessage(error.message || "Unable to calculate route. Please try again.");
  } finally {
    document.getElementById("routeBtn").disabled = false;
  }
}

function showRouteSteps(legs) {
  directionsList.innerHTML = "";

  const steps = [];
  legs.forEach(leg => {
    (leg.steps || []).forEach(step => {
      if (step.name || step.maneuver) {
        steps.push(step);
      }
    });
  });

  if (!steps.length) {
    directionsList.innerHTML = "<li>No turn-by-turn steps were returned.</li>";
    return;
  }

  steps.slice(0, 35).forEach(step => {
    const item = document.createElement("li");
    const instruction = describeManeuver(step.maneuver);
    const roadName = step.name ? ` — ${step.name}` : "";
    const distance = step.distance
      ? ` (${(step.distance / 1000).toFixed(1)} km)`
      : "";

    item.textContent = `${instruction}${roadName}${distance}`;
    directionsList.appendChild(item);
  });
}

function describeManeuver(maneuver) {
  if (!maneuver) return "Continue";

  const type = maneuver.type || "continue";
  const modifier = maneuver.modifier || "";

  const phrases = {
    depart: "Start",
    arrive: "Arrive at your destination",
    turn: `Turn ${modifier}`,
    "new name": "Continue",
    merge: `Merge ${modifier}`,
    fork: `Take the ${modifier} fork`,
    "end of road": `At the end of the road, turn ${modifier}`,
    roundabout: "Enter the roundabout",
    "roundabout turn": "At the roundabout, turn",
    "on ramp": "Take the ramp",
    "off ramp": "Take the exit ramp",
    continue: `Continue ${modifier}`
  };

  return phrases[type] || `Continue ${modifier}`.trim();
}

// Avoid interpreting geocoded or nearby place names as HTML.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

// Nearby places use OpenStreetMap's Overpass service.
const nearbyQueries = {
  hospital: 'node["amenity"="hospital"](around:5000,{lat},{lon});way["amenity"="hospital"](around:5000,{lat},{lon});',
  fuel: 'node["amenity"="fuel"](around:5000,{lat},{lon});way["amenity"="fuel"](around:5000,{lat},{lon});',
  food: 'node["amenity"~"restaurant|cafe|fast_food"](around:5000,{lat},{lon});way["amenity"~"restaurant|cafe|fast_food"](around:5000,{lat},{lon});',
  parking: 'node["amenity"="parking"](around:5000,{lat},{lon});way["amenity"="parking"](around:5000,{lat},{lon});'
};

async function searchNearby(kind) {
  nearbyLayer.clearLayers();
  nearbyList.innerHTML = "<li>Searching nearby places...</li>";

  const center = map.getCenter();
  const queryTemplate = nearbyQueries[kind];

  if (!queryTemplate) {
    nearbyList.innerHTML = "<li>Unknown place category.</li>";
    return;
  }

  const query = `
    [out:json][timeout:25];
    (
      ${queryTemplate.replaceAll("{lat}", center.lat).replaceAll("{lon}", center.lng)}
    );
    out center tags;
  `;

  try {
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      },
      body: `data=${encodeURIComponent(query)}`
    });

    if (!response.ok) {
      throw new Error("Nearby places service is unavailable.");
    }

    const data = await response.json();
    nearbyList.innerHTML = "";

    const elements = (data.elements || []).slice(0, 20);

    if (!elements.length) {
      nearbyList.innerHTML = "<li>No places found nearby. Try moving the map.</li>";
      return;
    }

    elements.forEach(element => {
      const lat = element.lat ?? element.center?.lat;
      const lon = element.lon ?? element.center?.lon;
      const name = element.tags?.name || `Unnamed ${kind}`;

      if (typeof lat !== "number" || typeof lon !== "number") return;

      L.marker([lat, lon])
        .addTo(nearbyLayer)
        .bindPopup(`<strong>${escapeHtml(name)}</strong><br>${escapeHtml(kind)}`);

      const item = document.createElement("li");
      item.textContent = name;
      item.style.cursor = "pointer";
      item.addEventListener("click", () => {
        map.setView([lat, lon], 15);
        nearbyLayer.eachLayer(layer => {
          if (layer.getLatLng &&
              layer.getLatLng().lat === lat &&
              layer.getLatLng().lng === lon) {
            layer.openPopup();
          }
        });
      });

      nearbyList.appendChild(item);
    });
  } catch (error) {
    console.error(error);
    nearbyList.innerHTML =
      "<li>Could not load nearby places. Please try again in a moment.</li>";
  }
}

// Demo traffic markers: illustrative only, not live traffic.
function createDemoTraffic() {
  trafficLayer.clearLayers();

  const demoPoints = [
    { name: "Bengaluru", lat: 12.9716, lon: 77.5946, level: "high" },
    { name: "Mysuru", lat: 12.2958, lon: 76.6394, level: "medium" },
    { name: "Chennai", lat: 13.0827, lon: 80.2707, level: "high" },
    { name: "Hyderabad", lat: 17.3850, lon: 78.4867, level: "medium" },
    { name: "Mumbai", lat: 19.0760, lon: 72.8777, level: "high" },
    { name: "Pune", lat: 18.5204, lon: 73.8567, level: "medium" },
    { name: "Delhi", lat: 28.6139, lon: 77.2090, level: "high" },
    { name: "Jaipur", lat: 26.9124, lon: 75.7873, level: "low" },
    { name: "Kochi", lat: 9.9312, lon: 76.2673, level: "medium" },
    { name: "Mangaluru", lat: 12.9141, lon: 74.8560, level: "low" }
  ];

  const colors = {
    low: "#28b76b",
    medium: "#ffad33",
    high: "#f04444"
  };

  demoPoints.forEach(point => {
    L.circleMarker([point.lat, point.lon], {
      radius: 9,
      color: "#ffffff",
      weight: 2,
      fillColor: colors[point.level],
      fillOpacity: 0.95
    })
      .bindPopup(
        `<strong>${point.name}</strong><br>Demo traffic: ${point.level}`
      )
      .addTo(trafficLayer);
  });
}

createDemoTraffic();

// Buttons and controls
document.getElementById("routeBtn").addEventListener("click", findRoute);

document.getElementById("clearBtn").addEventListener("click", () => {
  clearRoute();
  nearbyLayer.clearLayers();
  nearbyList.innerHTML = "<li>Choose a category to search nearby.</li>";
  setMessage("Route cleared.");
});

document.getElementById("resetMap").addEventListener("click", () => {
  map.fitBounds(INDIA_BOUNDS);
});

document.getElementById("stateToggle").addEventListener("change", event => {
  if (!stateLayer) return;

  if (event.target.checked) {
    stateLayer.addTo(map);
  } else {
    map.removeLayer(stateLayer);
  }
});

document.getElementById("trafficToggle").addEventListener("change", event => {
  if (event.target.checked) {
    trafficLayer.addTo(map);
  } else {
    map.removeLayer(trafficLayer);
  }
});

document.querySelectorAll("[data-kind]").forEach(button => {
  button.addEventListener("click", () => searchNearby(button.dataset.kind));
});

// Press Enter in either place field to calculate the route.
[sourceInput, destinationInput].forEach(input => {
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") findRoute();
  });
});