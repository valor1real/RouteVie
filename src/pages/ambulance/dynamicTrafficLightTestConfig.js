// ============================================================
// DYNAMIC TRAFFIC-LIGHT TEST CONFIGURATION
// ============================================================

export const DEFAULT_TEST_FIRE_ID = "1";

export const TEST_LED_ACTIVE = "VERT";

// All four routes reach their selected traffic light
// after the same duration from the start of GPS simulation.
export const TEST_ARRIVAL_AT_LIGHT_MS = 45000;

// Delay between GPS updates after passing the traffic light.
export const TEST_ROUTE_DELAY_MS = 500;

// GPS points are generated at approximately 25 m intervals.
const TEST_ROUTE_SPACING_METERS = 25;

const TEST_DISTANCE_AFTER_LIGHT_METERS = 150;

// ============================================================
// TRAFFIC-LIGHT ROUTES
//
// Each route contains:
// 1. Starting point
// 2. Fixed points that the ambulance must pass through
// 3. Traffic-light coordinates
// 4. Automatically generated finish point
// ============================================================

const TEST_TRAFFIC_LIGHTS = {
  1: {
    id_feu: 1,
    label: "FEU-001",

    start: {
      latitude: 31.66134,
      longitude: -8.015223,
    },

    fixedPoints: [
      { latitude: 31.657099, longitude: -8.01797 },
      { latitude: 31.655372, longitude: -8.018673 },
    ],

    trafficLight: {
      latitude: 31.654644,
      longitude: -8.018964,
    },
  },

  2: {
    id_feu: 2,
    label: "FEU-002",

    start: {
      latitude: 31.660729,
      longitude: -8.027309,
    },

    fixedPoints: [
      { latitude: 31.660013, longitude: -8.026361 },
      { latitude: 31.65895, longitude: -8.024555 },
      { latitude: 31.658403, longitude: -8.023774 },
    ],

    trafficLight: {
      latitude: 31.654472,
      longitude: -8.019425,
    },
  },

  3: {
    id_feu: 3,
    label: "FEU-003",

    start: {
      latitude: 31.644803,
      longitude: -8.019501,
    },

    fixedPoints: [
      { latitude: 31.650005, longitude: -8.020527 },
      { latitude: 31.650571, longitude: -8.020419 },
    ],

    trafficLight: {
      latitude: 31.653628,
      longitude: -8.019201,
    },
  },

  4: {
    id_feu: 4,
    label: "FEU-004",

    start: {
      latitude: 31.649038,
      longitude: -8.013738,
    },

    fixedPoints: [{ latitude: 31.652564, longitude: -8.017166 }],

    trafficLight: {
      latitude: 31.654029,
      longitude: -8.018694,
    },
  },
};

// ============================================================
// DISTANCE CALCULATION
// ============================================================

function getTestRouteDistanceMeters(a, b) {
  const meanLatitudeRadians = ((a.latitude + b.latitude) / 2) * (Math.PI / 180);

  const dx =
    (b.longitude - a.longitude) * 111320 * Math.cos(meanLatitudeRadians);

  const dy = (b.latitude - a.latitude) * 110540;

  return Math.hypot(dx, dy);
}

// ============================================================
// PROJECT A POINT ALONG A DIRECTION
// ============================================================

function projectTestRoutePoint(
  origin,
  directionFrom,
  directionTo,
  distanceMeters,
) {
  const latitudeRadians = origin.latitude * (Math.PI / 180);

  const dx =
    (directionTo.longitude - directionFrom.longitude) *
    111320 *
    Math.cos(latitudeRadians);

  const dy = (directionTo.latitude - directionFrom.latitude) * 110540;

  const length = Math.hypot(dx, dy);

  if (length < 0.01) {
    throw new Error(
      "Impossible de générer la route : deux points de direction sont identiques.",
    );
  }

  const offsetX = (dx / length) * distanceMeters;
  const offsetY = (dy / length) * distanceMeters;

  return {
    latitude: origin.latitude + offsetY / 110540,

    longitude:
      origin.longitude + offsetX / (111320 * Math.cos(latitudeRadians)),
  };
}

// ============================================================
// GENERATE GPS POINTS BETWEEN TWO CONTROL POINTS
// ============================================================

function appendTestRouteSegment(route, from, to, spacingMeters) {
  const segmentDistance = getTestRouteDistanceMeters(from, to);

  const steps = Math.max(1, Math.ceil(segmentDistance / spacingMeters));

  for (let step = 1; step <= steps; step += 1) {
    const ratio = step / steps;

    route.push({
      latitude: from.latitude + (to.latitude - from.latitude) * ratio,

      longitude: from.longitude + (to.longitude - from.longitude) * ratio,
    });
  }
}

// ============================================================
// GENERATE WAYPOINT SCHEDULE
//
// Every route reaches its traffic light at the same
// elapsed time, regardless of its total distance.
// ============================================================

function buildWaypointScheduleMs(
  start,
  waypoints,
  arrivalAtLightWaypointIndex,
) {
  let traveledDistance = 0;

  const cumulativeDistances = waypoints.map((point, index) => {
    const previousPoint = index === 0 ? start : waypoints[index - 1];

    traveledDistance += getTestRouteDistanceMeters(previousPoint, point);

    return traveledDistance;
  });

  const distanceToLight = cumulativeDistances[arrivalAtLightWaypointIndex];

  if (!Number.isFinite(distanceToLight) || distanceToLight <= 0) {
    throw new Error("Impossible de calculer le temps d'arrivée au feu.");
  }

  return cumulativeDistances.map((distance, index) => {
    // Before and at the traffic light:
    // distribute the route points over the shared arrival time.
    if (index <= arrivalAtLightWaypointIndex) {
      return Math.round(
        (distance / distanceToLight) * TEST_ARRIVAL_AT_LIGHT_MS,
      );
    }

    // After the traffic light:
    // continue using the existing 1-second interval.
    return (
      TEST_ARRIVAL_AT_LIGHT_MS +
      (index - arrivalAtLightWaypointIndex) * TEST_ROUTE_DELAY_MS
    );
  });
}

// ============================================================
// BUILD ONE COMPLETE ROUTE
// ============================================================

function buildTrafficLightTestRoute(config) {
  if (!Array.isArray(config.fixedPoints) || config.fixedPoints.length === 0) {
    throw new Error("Chaque route doit contenir au moins un point fixe.");
  }

  const lastFixedPoint = config.fixedPoints[config.fixedPoints.length - 1];

  // Finish 150 m beyond the traffic light,
  // following the direction of the incoming route.
  const finish = projectTestRoutePoint(
    config.trafficLight,
    lastFixedPoint,
    config.trafficLight,
    TEST_DISTANCE_AFTER_LIGHT_METERS,
  );

  const controlPoints = [
    config.start,
    ...config.fixedPoints,
    config.trafficLight,
  ];

  const completeRoute = [config.start];

  let arrivalAtLightWaypointIndex = -1;

  // Generate the route from the start through every fixed point
  // and finally to the traffic light.
  for (let index = 0; index < controlPoints.length - 1; index += 1) {
    appendTestRouteSegment(
      completeRoute,
      controlPoints[index],
      controlPoints[index + 1],
      TEST_ROUTE_SPACING_METERS,
    );

    // Save the waypoint index corresponding to the traffic light.
    if (index === controlPoints.length - 2) {
      arrivalAtLightWaypointIndex = completeRoute.length - 2;
    }
  }

  // Continue 150 m beyond the traffic light.
  appendTestRouteSegment(
    completeRoute,
    config.trafficLight,
    finish,
    TEST_ROUTE_SPACING_METERS,
  );

  const waypoints = completeRoute.slice(1);

  const waypointScheduleMs = buildWaypointScheduleMs(
    config.start,
    waypoints,
    arrivalAtLightWaypointIndex,
  );

  return {
    id_feu: config.id_feu,
    label: config.label,

    start: config.start,
    trafficLight: config.trafficLight,
    finish,

    waypoints,
    waypointScheduleMs,
    arrivalAtLightWaypointIndex,
  };
}

// ============================================================
// GENERATE ALL FOUR ROUTES
// ============================================================

export const TEST_ROUTES = Object.fromEntries(
  Object.entries(TEST_TRAFFIC_LIGHTS).map(([key, config]) => [
    key,
    buildTrafficLightTestRoute(config),
  ]),
);
