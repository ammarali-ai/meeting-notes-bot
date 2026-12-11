// Mock Discord + Gemini APIs for the n8n end-to-end test. No dependencies.
// Records every request so run_e2e.mjs can check what the workflow sent.
import http from 'node:http';

const PORT = Number(process.env.MOCK_PORT || 5699);
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || 'test-bot-token';
const GEMINI_KEY = process.env.GEMINI_API_KEY || 'test-gemini-key';
const log = [];
let nextId = 900000000000000000n;
const id = () => String(nextId++);

// Channel 111111111111111111 has a short meeting; 222222222222222222 has only bot/system messages.
const MESSAGES = {
  '111111111111111111': [
    { id: '3', type: 0, content: 'Sara will send the client proposal by 2026-12-15.', timestamp: '2026-12-01T10:12:00Z', author: { id: '2', username: 'sara', global_name: 'Sara', bot: false } },
    { id: '2', type: 0, content: 'Agreed: we launch the demo on Monday.', timestamp: '2026-12-01T10:05:00Z', author: { id: '1', username: 'ali', global_name: null, bot: false } },
    { id: '4', type: 0, content: 'Summary bot ping', timestamp: '2026-12-01T10:13:00Z', author: { id: '9', username: 'somebot', bot: true } },
    { id: '1', type: 0, content: 'Morning team, agenda: demo launch and proposal.', timestamp: '2026-12-01T10:00:00Z', author: { id: '1', username: 'ali', global_name: null, bot: false } },
  ],
  '222222222222222222': [
    { id: '5', type: 6, content: '', timestamp: '2026-12-01T09:00:00Z', author: { id: '1', username: 'ali', bot: false } },
    { id: '6', type: 0, content: 'beep', timestamp: '2026-12-01T09:01:00Z', author: { id: '9', username: 'somebot', bot: true } },
  ],
};

const GEMINI_NOTES = {
  summary: 'The team agreed to launch the demo on Monday and assigned the client proposal.',
  key_topics: ['Demo launch', 'Client proposal'],
  action_items: [{ task: 'Send the client proposal', owner: 'Sara', due_date: '2026-12-15', priority: 'high' }],
  decisions: [{ decision: 'Launch the demo on Monday', rationale: '', decided_by: 'Team' }],
  open_questions: [],
  next_meeting: null,
  sentiment: 'productive',
  participants: ['ali', 'Sara'],
  duration_estimate: '12 minutes',
};

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = { _unparsable: raw }; }
    const entry = { method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: req.headers, body };
    if (url.pathname === '/_log') return send(res, 200, log);
    if (url.pathname === '/_reset') { log.length = 0; return send(res, 200, { ok: true }); }
    log.push(entry);

    if (url.pathname.startsWith('/discord/api/v10/')) {
      if (req.headers.authorization !== `Bot ${BOT_TOKEN}`) return send(res, 401, { message: '401: Unauthorized' });
      const p = url.pathname.replace('/discord/api/v10', '').split('/').filter(Boolean);
      // GET /channels/:id/messages
      if (req.method === 'GET' && p[0] === 'channels' && p[2] === 'messages' && p.length === 3) {
        const limit = Number(url.searchParams.get('limit') || 50);
        return send(res, 200, (MESSAGES[p[1]] || []).slice(0, limit));
      }
      // POST /channels/:id/messages
      if (req.method === 'POST' && p[0] === 'channels' && p[2] === 'messages' && p.length === 3) {
        const text = typeof body?.content === 'string' ? body.content : '';
        if (text.length > 2000) return send(res, 400, { message: 'content over 2000 characters' });
        if (!body || (!body.content && !body.embeds)) return send(res, 400, { message: 'Cannot send an empty message' });
        return send(res, 200, { id: id(), channel_id: p[1], content: text });
      }
      // POST /channels/:id/messages/:mid/threads
      if (req.method === 'POST' && p[0] === 'channels' && p[2] === 'messages' && p[4] === 'threads') {
        if (!body?.name) return send(res, 400, { message: 'name required' });
        return send(res, 201, { id: id(), parent_id: p[1], name: body.name, type: 11 });
      }
      return send(res, 404, { message: 'mock: unknown Discord route' });
    }

    if (url.pathname.startsWith('/gemini/v1beta/models/') && url.pathname.endsWith(':generateContent')) {
      if (req.headers['x-goog-api-key'] !== GEMINI_KEY) return send(res, 400, { error: { message: 'API key not valid' } });
      if (url.searchParams.has('key')) return send(res, 400, { error: { message: 'mock: key must not be in the URL' } });
      const prompt = body?.contents?.[0]?.parts?.[0]?.text || '';
      const isDigest = prompt.includes('WEEKLY DIGEST');
      const out = isDigest
        ? { week_of: '2026-11-30', meeting_count: 1, themes: [{ theme: 'Launch', context: 'Demo launch planning.', meetings: ['standup'] }], top_decisions: ['Launch the demo on Monday'], open_action_items: [{ task: 'Send the client proposal', owner: 'Sara', priority: 'high', from_meeting: 'standup' }], blockers: [], highlights: 'A focused week centred on the demo launch.' }
        : GEMINI_NOTES;
      return send(res, 200, { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(out) }] } }], usageMetadata: { totalTokenCount: 321 } });
    }
    return send(res, 404, { message: 'mock: unknown route' });
  });
});

server.listen(PORT, '127.0.0.1', () => console.log(`mock listening on ${PORT}`));
