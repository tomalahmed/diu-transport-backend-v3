const { askAssistant } = require('../services/assistantService');
const { askGemini, isGeminiConfigured } = require('../services/geminiAssistant');

function normalizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) {
    return [];
  }

  return rawHistory
    .filter(
      (turn) =>
        turn &&
        (turn.role === 'user' || turn.role === 'assistant') &&
        typeof turn.text === 'string' &&
        turn.text.trim(),
    )
    .slice(-6)
    .map((turn) => ({
      role: turn.role,
      text: turn.text.trim().slice(0, 500),
    }));
}

async function ask(req, res) {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';

    if (!question) {
      return res.status(400).json({ message: 'question is required' });
    }

    if (question.length > 500) {
      return res.status(400).json({ message: 'question must be 500 characters or fewer' });
    }

    const history = normalizeHistory(req.body?.history);

    if (isGeminiConfigured()) {
      try {
        const llmResult = await askGemini(question, history);
        return res.json({
          answer: llmResult.answer,
          intent: llmResult.intent,
          mode: 'llm',
        });
      } catch (error) {
        console.error('Gemini assistant failed, falling back to rules:', error.message);
      }
    }

    const result = await askAssistant(question);

    res.json({
      answer: result.answer,
      intent: result.intent,
      mode: 'rules',
    });
  } catch (error) {
    console.error('assistant ask error:', error);
    res.status(500).json({ message: 'Failed to answer question' });
  }
}

module.exports = { ask };
