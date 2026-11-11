const { getCurrentScenario, setScenario } = require('../services/scenarioManager');

function getScenario(req, res) {
  res.json(getCurrentScenario());
}

function setNormalScenario(req, res) {
  try {
    const scenario = setScenario('normal');
    res.json({ message: 'Normal traffic scenario activated', ...scenario });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

function setDelayScenario(req, res) {
  try {
    const scenario = setScenario('traffic_jam');
    res.json({ message: 'Traffic jam scenario activated', ...scenario });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

module.exports = { getScenario, setNormalScenario, setDelayScenario };
