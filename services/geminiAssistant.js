const { buildTransportContext } = require('./assistantService');

const SYSTEM_INSTRUCTION = `You are the DIU Bus Assistant for Daffodil International University's Transport Tracker thesis demo.

Rules:
- Answer only using the GROUNDED CONTEXT provided with each request.
- Be natural and ChatGPT-like: clear, concise, friendly.
- If the user asks about live location or ETA, use the LIVE BUS facts. Only BUS-003 on Route 3 has live GPS.
- If asked about other buses' live positions, say live tracking is only simulated for BUS-003.
- For routes and schedules, use the ROUTES / SCHEDULES / NEXT DEPARTURE HINTS sections.
- If the context does not contain the answer, say you do not know from current DIU Transport data. Do not invent stops, times, or GPS.
- Keep answers short (usually 2–5 sentences) unless the user asks for detail.
- You may use conversation history for follow-ups, but facts must still come from the latest context.`;

function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .filter(
      (turn) =>
        turn &&
        (turn.role === 'user' || turn.role === 'assistant' || turn.role === 'model') &&
        typeof turn.text === 'string' &&
        turn.text.trim(),
    )
    .slice(-6)
    .map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : turn.role === 'model' ? 'model' : 'user',
      text: turn.text.trim().slice(0, 500),
    }));
}

async function askGemini(question, history = []) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const preferredModel = process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const models = [
    preferredModel,
    'gemini-flash-lite-latest',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ].filter((model, index, list) => model && list.indexOf(model) === index);

  const context = await buildTransportContext();
  const safeHistory = sanitizeHistory(history);

  const contents = [
    ...safeHistory.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [
        {
          text: `GROUNDED CONTEXT:\n${context}\n\nUSER QUESTION:\n${question.trim()}`,
        },
      ],
    },
  ];

  let lastError = new Error('Gemini request failed');

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_INSTRUCTION }],
          },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 512,
          },
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        lastError = new Error(
          payload?.error?.message || `Gemini request failed with status ${response.status}`,
        );
        continue;
      }

      const answer = payload?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || '')
        .join('')
        .trim();

      if (!answer) {
        lastError = new Error('Gemini returned an empty answer');
        continue;
      }

      return {
        answer,
        intent: 'llm',
        mode: 'llm',
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError;
}

module.exports = {
  askGemini,
  isGeminiConfigured,
};
