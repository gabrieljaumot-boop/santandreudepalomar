// Funció serverless de l'Assistent Andreuenc.
// El model, el límit de tokens i el prompt de sistema es fixen aquí (no al navegador),
// perquè la clau d'API no es pugui fer servir com a proxy obert.
const SYSTEM_PROMPT = require('./system-prompt.js');

// Models per ordre de preferència: si l'API no reconeix el primer, prova el següent
const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5'];
const MAX_TOKENS = 1200;   // marge per si el model raona abans de respondre
const MAX_MESSAGES = 20;      // últims torns que s'envien
const MAX_CHARS = 2000;       // per missatge de l'usuari
const DEADLINE_MS = 9000;     // Netlify talla les funcions síncrones als 10 s

const json = (statusCode, obj) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(obj),
});

async function callModel(model, messages, signal) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY || '',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model, max_tokens: MAX_TOKENS, system: SYSTEM_PROMPT, messages }),
  });
  let data = {};
  try { data = await response.json(); } catch { /* resposta no JSON */ }
  return { ok: response.ok, status: response.status, data };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('Falta la variable ANTHROPIC_API_KEY a Netlify');
    return json(500, { error: 'config', code: 'no_api_key' });
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON', code: 'bad_json' }); }

  const raw = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const messages = raw
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, m.role === 'user' ? MAX_CHARS : 8000) }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json(400, { error: 'No user message', code: 'no_user_message' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEADLINE_MS);
  try {
    let last;
    for (const model of MODELS) {
      last = await callModel(model, messages, controller.signal);
      if (last.ok) {
        // Els models nous poden retornar altres blocs (p. ex. raonament) abans del text:
        // ens quedem només amb els blocs de text i els unim
        const blocks = Array.isArray(last.data.content) ? last.data.content : [];
        const text = blocks.filter((b) => b && b.type === 'text' && b.text).map((b) => b.text).join('\n\n').trim();
        if (!text) {
          console.error('Resposta sense text', model, last.data.stop_reason, JSON.stringify(blocks.map((b) => b && b.type)));
          return json(502, { error: 'empty', code: 'empty ' + (last.data.stop_reason || '') });
        }
        return json(200, { content: [{ type: 'text', text }], model });
      }
      const type = last.data && last.data.error && last.data.error.type;
      console.error('Anthropic API error', model, last.status, JSON.stringify(last.data).slice(0, 500));
      // Només té sentit provar un altre model si el problema és el model
      if (!(last.status === 404 || type === 'not_found_error')) break;
    }
    const err = (last && last.data && last.data.error) || {};
    return json(502, { error: 'upstream', code: `${last ? last.status : 0} ${err.type || ''}`.trim(), detail: (err.message || '').slice(0, 200) });
  } catch (e) {
    if (e && e.name === 'AbortError') {
      console.error('Temps esgotat esperant l\'API');
      return json(504, { error: 'timeout', code: 'timeout' });
    }
    console.error(e);
    return json(500, { error: 'server', code: 'server' });
  } finally {
    clearTimeout(timer);
  }
};
