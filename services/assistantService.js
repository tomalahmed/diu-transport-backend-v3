const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const { getGpsSimulator } = require('./gpsSimulator');

const ROUTE_3_STOPS = [
  'Ashulia Campus',
  'Birulia',
  'Mirpur-14',
  'Mirpur-12',
  'Mirpur-10',
  'Mirpur-1',
];

const FALLBACK_ANSWER =
  'I can help with: (1) where BUS-003 is now, (2) when BUS-003 will reach a Route 3 stop, (3) which route serves a stop, and (4) the next listed departure for a route. Try “Where is BUS-003 now?” or “Next Route 3 weekday bus?”';

function normalizeQuestion(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function matchesStop(candidate, target) {
  const current = String(candidate || '').toLowerCase();
  const stop = String(target || '').toLowerCase();

  if (!current || !stop) {
    return false;
  }

  return current === stop || current.includes(stop) || stop.includes(current);
}

function extractStopName(question, stopNames) {
  const sorted = [...stopNames].sort((a, b) => b.length - a.length);

  for (const stop of sorted) {
    if (question.includes(stop.toLowerCase())) {
      return stop;
    }
  }

  return null;
}

function detectRouteId(question) {
  const routeNumber = question.match(/\broute[\s-]?([1-4])\b/);
  if (routeNumber) {
    return `route-${routeNumber[1]}`;
  }

  if (question.includes('dhanmondi')) {
    return 'route-1';
  }
  if (question.includes('uttara')) {
    return 'route-2';
  }
  if (question.includes('mirpur')) {
    return 'route-3';
  }
  if (question.includes('mohakhali')) {
    return 'route-4';
  }

  return null;
}

function detectDayType(question) {
  if (/\b(weekend|saturday|sunday|sat|sun)\b/.test(question)) {
    return 'weekend';
  }

  if (/\b(weekday|monday|tuesday|wednesday|thursday|friday)\b/.test(question)) {
    return 'weekday';
  }

  return getDhakaDayType();
}

function getDhakaDayType() {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    weekday: 'short',
  }).format(new Date());

  return weekday === 'Sat' || weekday === 'Sun' ? 'weekend' : 'weekday';
}

function getDhakaMinutesNow() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(new Date());

  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);

  return hour * 60 + minute;
}

function parseDepartureMinutes(departure) {
  const match = String(departure || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

  if (!match) {
    return null;
  }

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3].toUpperCase();

  if (period === 'AM') {
    if (hour === 12) {
      hour = 0;
    }
  } else if (hour !== 12) {
    hour += 12;
  }

  return hour * 60 + minute;
}

function detectIntent(question) {
  const hasEtaKeyword = /\b(when|reach|arrive|arrival|eta|how long)\b/.test(question);
  const hasNextKeyword =
    /\b(next bus|next departure|schedule|departure|when is the next|next route)\b/.test(question) ||
    (/\bnext\b/.test(question) && /\b(bus|route|weekday|weekend)\b/.test(question));
  const hasRouteKeyword =
    /\b(which route|route to|goes to|serve|serves|how (?:do|can) i get|get to)\b/.test(question);
  const hasLocationKeyword =
    /\b(where|location|now|current)\b/.test(question) ||
    /\bbus[\s-]?003\b/.test(question);

  const route3Stop = extractStopName(question, ROUTE_3_STOPS);

  if (hasEtaKeyword && route3Stop) {
    return { intent: 'eta_stop', stopName: route3Stop };
  }

  if (hasNextKeyword) {
    return {
      intent: 'next_departure',
      routeId: detectRouteId(question),
      dayType: detectDayType(question),
    };
  }

  if (hasRouteKeyword) {
    return { intent: 'route_for_stop' };
  }

  if (hasLocationKeyword && !hasEtaKeyword) {
    return { intent: 'live_location' };
  }

  if (hasEtaKeyword) {
    return { intent: 'eta_stop', stopName: route3Stop };
  }

  return { intent: 'fallback' };
}

function answerLiveLocation() {
  const simulator = getGpsSimulator();
  const snapshot = simulator?.getSnapshot?.();

  if (!snapshot) {
    return {
      intent: 'live_location',
      answer:
        'Live tracking is only simulated for BUS-003 on Route 3, and the simulator is not running right now.',
    };
  }

  const trafficNote =
    snapshot.status === 'delayed' ? ' Status: delayed (Traffic Jam scenario).' : '';

  return {
    intent: 'live_location',
    answer: `${snapshot.busId} on ${snapshot.routeLabel} is now at ${snapshot.currentLocation}. Next stop: ${snapshot.nextStop}.${trafficNote}`,
  };
}

function estimateMinutesToStop(snapshot, stopName) {
  const { points, pointIndex, intervalMs } = snapshot;
  const exactIndexes = [];

  for (let index = 0; index < points.length; index += 1) {
    if (points[index].stopName.toLowerCase() === stopName.toLowerCase()) {
      exactIndexes.push(index);
    }
  }

  let matchIndex = exactIndexes.find((index) => index >= pointIndex);

  if (matchIndex === undefined && exactIndexes.length === 0) {
    for (let offset = 0; offset < points.length; offset += 1) {
      const index = (pointIndex + offset) % points.length;
      if (matchesStop(points[index].stopName, stopName)) {
        matchIndex = index;
        break;
      }
    }
  } else if (matchIndex === undefined) {
    matchIndex = exactIndexes[0];
  }

  if (matchIndex === undefined) {
    return null;
  }

  const remainingPoints =
    matchIndex >= pointIndex
      ? matchIndex - pointIndex
      : points.length - pointIndex + matchIndex;

  const minutes = Math.max(1, Math.round((remainingPoints * intervalMs) / 60000));

  return { minutes, remainingPoints, wrapped: matchIndex < pointIndex };
}

function answerEtaStop(stopName) {
  const simulator = getGpsSimulator();
  const snapshot = simulator?.getSnapshot?.();

  if (!snapshot) {
    return {
      intent: 'eta_stop',
      answer:
        'Live tracking is only simulated for BUS-003 on Route 3, and the simulator is not running right now.',
    };
  }

  if (!stopName) {
    return {
      intent: 'eta_stop',
      answer: `Please name a Route 3 stop. Supported stops: ${ROUTE_3_STOPS.join(', ')}.`,
    };
  }

  const estimate = estimateMinutesToStop(snapshot, stopName);

  if (!estimate) {
    return {
      intent: 'eta_stop',
      answer: `I could not match “${stopName}” on the BUS-003 path. Route 3 stops are: ${ROUTE_3_STOPS.join(', ')}.`,
    };
  }

  const trafficNote =
    snapshot.status === 'delayed'
      ? ' Traffic Jam is active, so this estimate uses the slower tick interval.'
      : '';
  const loopNote = estimate.wrapped
    ? ' The bus has already passed that stop on this loop, so this is for the next loop.'
    : '';

  return {
    intent: 'eta_stop',
    answer: `${snapshot.busId} is currently at ${snapshot.currentLocation}. Estimated arrival at ${stopName}: about ${estimate.minutes} minute${estimate.minutes === 1 ? '' : 's'}.${loopNote}${trafficNote}`,
  };
}

async function answerRouteForStop(question) {
  const routes = await Route.find().sort({ numericId: 1 }).lean();
  const allStops = [
    ...new Set(
      routes.flatMap((route) => route.stops.map((stop) => stop.name)),
    ),
  ];
  const stopName = extractStopName(question, allStops);

  if (!stopName) {
    return {
      intent: 'route_for_stop',
      answer:
        'Please name a stop, for example Dhanmondi, Mirpur-10, Uttara Sector 10, or Mohakhali.',
    };
  }

  const matches = routes.filter((route) =>
    route.stops.some((stop) => matchesStop(stop.name, stopName)),
  );

  if (matches.length === 0) {
    return {
      intent: 'route_for_stop',
      answer: `No seeded route currently lists “${stopName}” as a stop.`,
    };
  }

  const labels = matches.map((route) => route.name).join('; ');

  return {
    intent: 'route_for_stop',
    answer: `${stopName} is served by: ${labels}.`,
  };
}

async function answerNextDeparture(routeId, dayType) {
  const selectedRouteId = routeId || 'route-3';
  const usedDefaultRoute = !routeId;
  const schedules = await Schedule.find({ dayType, routeId: selectedRouteId })
    .sort({ departure: 1 })
    .lean();

  if (schedules.length === 0) {
    return {
      intent: 'next_departure',
      answer: `No ${dayType} departures are listed for ${selectedRouteId}.`,
    };
  }

  const nowMinutes = getDhakaMinutesNow();
  const withMinutes = schedules
    .map((schedule) => ({
      ...schedule,
      minutes: parseDepartureMinutes(schedule.departure),
    }))
    .filter((schedule) => schedule.minutes !== null)
    .sort((a, b) => a.minutes - b.minutes);

  if (withMinutes.length === 0) {
    return {
      intent: 'next_departure',
      answer: `Schedule times for ${selectedRouteId} could not be parsed.`,
    };
  }

  const upcoming = withMinutes.find((schedule) => schedule.minutes > nowMinutes);
  const chosen = upcoming || withMinutes[0];
  const tomorrowNote = upcoming
    ? ''
    : ' No more departures left for today on this list, so this is the first departure on the next matching day.';
  const defaultNote = usedDefaultRoute
    ? ' (Defaulted to Route 3, the live demo route.)'
    : '';

  return {
    intent: 'next_departure',
    answer: `Next ${dayType} departure for ${chosen.routeLabel}: ${chosen.departure} from ${chosen.from} to ${chosen.to} (every ${chosen.frequency}).${tomorrowNote}${defaultNote}`,
  };
}

async function askAssistant(rawQuestion) {
  const question = normalizeQuestion(rawQuestion);

  if (!question) {
    return { intent: 'fallback', answer: FALLBACK_ANSWER };
  }

  const detected = detectIntent(question);

  switch (detected.intent) {
    case 'live_location':
      return answerLiveLocation();
    case 'eta_stop':
      return answerEtaStop(detected.stopName);
    case 'route_for_stop':
      return answerRouteForStop(question);
    case 'next_departure':
      return answerNextDeparture(detected.routeId, detected.dayType);
    default:
      return { intent: 'fallback', answer: FALLBACK_ANSWER };
  }
}

function formatDhakaClock() {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    weekday: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

async function buildTransportContext() {
  const dayType = getDhakaDayType();
  const nowMinutes = getDhakaMinutesNow();
  const simulator = getGpsSimulator();
  const snapshot = simulator?.getSnapshot?.() || null;

  const routes = await Route.find().sort({ numericId: 1 }).lean();
  const schedules = await Schedule.find().sort({ dayType: 1, departure: 1 }).lean();

  const routeLines = routes.map((route) => {
    const stops = route.stops.map((stop) => stop.name).join(' → ');
    return `- ${route.name} (${route.routeId}): stops ${stops}; duration ${route.duration}; frequency ${route.frequencyLabel || route.frequency}`;
  });

  const scheduleByDay = { weekday: [], weekend: [] };
  for (const schedule of schedules) {
    const bucket = scheduleByDay[schedule.dayType];
    if (!bucket) {
      continue;
    }
    bucket.push(
      `- ${schedule.routeLabel} (${schedule.routeId}): ${schedule.departure} from ${schedule.from} to ${schedule.to} every ${schedule.frequency}`,
    );
  }

  const nextDepartures = [];
  for (const route of routes) {
    for (const type of ['weekday', 'weekend']) {
      const routeSchedules = schedules
        .filter((item) => item.routeId === route.routeId && item.dayType === type)
        .map((item) => ({
          ...item,
          minutes: parseDepartureMinutes(item.departure),
        }))
        .filter((item) => item.minutes !== null)
        .sort((a, b) => a.minutes - b.minutes);

      if (routeSchedules.length === 0) {
        continue;
      }

      const upcoming =
        type === dayType
          ? routeSchedules.find((item) => item.minutes > nowMinutes) || routeSchedules[0]
          : routeSchedules[0];
      const note =
        type === dayType && upcoming.minutes <= nowMinutes
          ? ' (first listed departure after end of today)'
          : '';
      nextDepartures.push(
        `- Next ${type} for ${route.routeId}: ${upcoming.departure} ${upcoming.from} → ${upcoming.to}${note}`,
      );
    }
  }

  let liveBlock =
    'LIVE TRACKING: Only BUS-003 on Route 3 is simulated. No other bus has live GPS in this demo.';

  if (snapshot) {
    const etaLines = ROUTE_3_STOPS.map((stopName) => {
      const estimate = estimateMinutesToStop(snapshot, stopName);
      if (!estimate) {
        return `- ${stopName}: unavailable`;
      }
      const wrap = estimate.wrapped ? ' (next loop)' : '';
      return `- ${stopName}: about ${estimate.minutes} min${wrap}`;
    });

    liveBlock = [
      `LIVE BUS: ${snapshot.busId} on ${snapshot.routeLabel}`,
      `- Current location: ${snapshot.currentLocation}`,
      `- Next stop: ${snapshot.nextStop}`,
      `- Status: ${snapshot.status}${snapshot.status === 'delayed' ? ' (Traffic Jam scenario)' : ' (normal)'}`,
      `- Simulator tick interval: ${snapshot.intervalMs} ms`,
      '- Estimated minutes to Route 3 stops from current position:',
      ...etaLines,
    ].join('\n');
  }

  return [
    'DIU TRANSPORT GROUNDED CONTEXT',
    `Local time (Asia/Dhaka): ${formatDhakaClock()} (${dayType})`,
    '',
    'LIMITS:',
    '- Live GPS exists only for BUS-003 / Route 3 (software simulation).',
    '- Do not invent locations for BUS-001, BUS-002, or other buses.',
    '- Schedules and routes below come from the app database.',
    '',
    liveBlock,
    '',
    'ROUTES:',
    ...routeLines,
    '',
    'WEEKDAY SCHEDULES:',
    ...(scheduleByDay.weekday.length ? scheduleByDay.weekday : ['- none']),
    '',
    'WEEKEND SCHEDULES:',
    ...(scheduleByDay.weekend.length ? scheduleByDay.weekend : ['- none']),
    '',
    'NEXT DEPARTURE HINTS:',
    ...nextDepartures,
  ].join('\n');
}

module.exports = {
  askAssistant,
  buildTransportContext,
  normalizeQuestion,
  detectIntent,
  ROUTE_3_STOPS,
};
