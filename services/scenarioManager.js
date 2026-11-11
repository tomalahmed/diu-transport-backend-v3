const { getGpsSimulator } = require('./gpsSimulator');

const SCENARIOS = {
  normal: {
    name: 'normal',
    label: 'Normal Traffic',
    intervalMs: Number(process.env.GPS_INTERVAL_MS) || 3000,
    status: 'active',
  },
  traffic_jam: {
    name: 'traffic_jam',
    label: 'Traffic Jam',
    intervalMs: Number(process.env.GPS_DELAY_INTERVAL_MS) || 8000,
    status: 'delayed',
  },
};

let currentScenario = 'normal';

function getCurrentScenario() {
  return {
    scenario: currentScenario,
    ...SCENARIOS[currentScenario],
  };
}

function setScenario(scenarioName) {
  const scenario = SCENARIOS[scenarioName];

  if (!scenario) {
    throw new Error('Invalid scenario');
  }

  const simulator = getGpsSimulator();

  if (!simulator) {
    throw new Error('GPS simulator is not running');
  }

  simulator.setIntervalMs(scenario.intervalMs);
  simulator.setStatus(scenario.status);
  currentScenario = scenarioName;

  return getCurrentScenario();
}

module.exports = { getCurrentScenario, setScenario, SCENARIOS };
