// Funció serverless de l'Assistent Andreuenc.
// El model, el límit de tokens i el prompt de sistema es fixen aquí (no al navegador),
// perquè la clau d'API no es pugui fer servir com a proxy obert.
const SYSTEM_PROMPT = require('./system-prompt.js');

const MODEL = 'claude-sonnet-5-5';
const MAX_TOKENS = 1000;
const MAX_MESSAGES = 20;      // últims torns que s'envien
const MAX_CHARS = 2000;       // per missatge de l'usuari

const json = (statusCode, obj) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(obj),
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON' }); }

  const raw = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const messages = raw
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, m.role === 'user' ? MAX_CHARS : 8000) }));
  // L'API exigeix que la conversa comenci per un missatge de l'usuari
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json(400, { error: 'No user message' });
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, system: SYSTEM_PROMPT, messages }),
    });
    const data = await response.json();
    if (!response.ok) {
      console.error('Anthropic API error', response.status, JSON.stringify(data).slice(0, 500));
      return json(502, { error: 'upstream' });
    }
    return json(200, { content: data.content });
  } catch (err) {
    console.error(err);
    return json(500, { error: 'server' });
  }
};
