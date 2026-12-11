// End-to-end test: imports the real workflow files into a throwaway n8n, points Discord and
// Gemini at mock_server.mjs, fires the webhook and checks what the workflow sent.
//
// Usage (needs n8n 2.x installed, e.g. `npm i n8n@2.50.9` in some folder, and Node 24+):
//   N8N_BIN=/path/to/node_modules/.bin/n8n node n8n/e2e/run_e2e.mjs
//
// Google Sheets nodes are disabled in the test copy (they need a real Google account),
// so the Sheets steps are NOT covered by this test.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const wfDir = join(here, '..', 'workflows');
const N8N = process.env.N8N_BIN || 'n8n';
const MOCK_PORT = 5699;
const N8N_PORT = 5688;
const SECRET = 'e2e-secret-value-123';
const work = mkdtempSync(join(tmpdir(), 'n8n-e2e-'));
const env = {
  ...process.env,
  N8N_USER_FOLDER: work,
  N8N_PORT: String(N8N_PORT),
  N8N_LISTEN_ADDRESS: '127.0.0.1',
  N8N_DIAGNOSTICS_ENABLED: 'false',
  N8N_PERSONALIZATION_ENABLED: 'false',
  N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
  N8N_BLOCK_ENV_ACCESS_IN_NODE: 'false',
  N8N_ENCRYPTION_KEY: 'e2e-only-encryption-key-0123456789',
  DISCORD_API_BASE: `http://127.0.0.1:${MOCK_PORT}/discord/api/v10`,
  GEMINI_API_BASE: `http://127.0.0.1:${MOCK_PORT}/gemini`,
  DISCORD_BOT_TOKEN: 'test-bot-token',
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_MODEL: 'gemini-3.5-flash-lite',
  DIGEST_CHANNEL_ID: '333333333333333333',
  DISCORD_ERROR_CHANNEL_ID: '444444444444444444',
  GOOGLE_SHEETS_ID: 'not-used-in-e2e',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(args) { return runWith(args, {}); }
function runWith(args, extraEnv) {
  return new Promise((resolve, reject) => {
    const p = spawn(N8N, args, { env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('exit', (code) => (code === 0 ? resolve(out) : reject(new Error(`n8n ${args.join(' ')} failed:\n${out}`))));
  });
}

async function mockLog() { return (await fetch(`http://127.0.0.1:${MOCK_PORT}/_log`)).json(); }
async function mockReset() { await fetch(`http://127.0.0.1:${MOCK_PORT}/_reset`); }

async function waitFor(check, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    const log = await mockLog();
    if (check(log)) return log;
    if (Date.now() > end) return log;
    await sleep(500);
  }
}

// Test copies: Sheets nodes disabled (passed through).
const testDir = join(work, 'wf');
mkdirSync(testDir, { recursive: true });
for (const f of ['meeting_notes_main.json', 'scheduled_digest.json', 'error_handler.json']) {
  const wf = JSON.parse(readFileSync(join(wfDir, f), 'utf8'));
  for (const n of wf.nodes) if (n.type === 'n8n-nodes-base.googleSheets') n.disabled = true;
  if (f === 'scheduled_digest.json') {
    // The CLI can only start a workflow from an Execute Workflow Trigger, so the test copy gets one
    // wired in parallel to the schedule trigger. The real file is unchanged.
    wf.nodes.push({ parameters: { inputSource: 'passthrough' }, id: 'cli', name: 'CLI Start', type: 'n8n-nodes-base.executeWorkflowTrigger', typeVersion: 1.1, position: [0, 500] });
    wf.connections['CLI Start'] = { main: [[{ node: 'Read MeetingLog', type: 'main', index: 0 }]] };
  }
  writeFileSync(join(testDir, f), JSON.stringify(wf));
}
writeFileSync(join(work, 'creds.json'), JSON.stringify([
  { id: 'botSecretHeader', name: 'Bot secret header', type: 'httpHeaderAuth', data: { name: 'X-Bot-Secret', value: SECRET } },
]));

const mock = spawn(process.execPath, [join(here, 'mock_server.mjs')], { env: { ...env, MOCK_PORT: String(MOCK_PORT) }, stdio: 'inherit' });
let n8n;
const results = [];
const check = (name, fn) => { try { fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name}: ${e.message}`]); } };

try {
  await run(['import:credentials', `--input=${join(work, 'creds.json')}`]);
  await run(['import:workflow', '--separate', `--input=${testDir}`]);
  await run(['publish:workflow', '--id=meetingNotesMain']);
  await run(['publish:workflow', '--id=meetingNotesErrors']); // n8n 2.x runs an error workflow only when published
  n8n = spawn(N8N, ['start'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let n8nOut = '';
  n8n.stdout.on('data', (d) => { n8nOut += d; });
  n8n.stderr.on('data', (d) => { n8nOut += d; });
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`http://127.0.0.1:${N8N_PORT}/healthz`)).ok) break; } catch { /* not up yet */ }
    await sleep(1000);
  }
  const hook = `http://127.0.0.1:${N8N_PORT}/webhook/meeting-notes`;
  // Wait until the published webhook is registered (404 until then).
  for (let i = 0; i < 60; i++) {
    const r = await fetch(hook, { method: 'POST', headers: { 'X-Bot-Secret': 'probe' }, body: '{}' }).catch(() => null);
    if (r && r.status !== 404) break;
    await sleep(1000);
  }
  const payload = (channel_id) => ({ channel_id, channel_name: 'standup', guild_id: '555555555555555555', trigger_type: 'slash_command', user_id: '1', timestamp: '2026-12-01T10:20:00Z', limit: 200 });

  // 1. Wrong secret is rejected.
  const bad = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bot-Secret': 'wrong' }, body: JSON.stringify(payload('111111111111111111')) });
  check('webhook rejects a wrong X-Bot-Secret (403)', () => assert.equal(bad.status, 403));

  // 2. Happy path.
  await mockReset();
  const ok = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bot-Secret': SECRET }, body: JSON.stringify(payload('111111111111111111')) });
  check('webhook accepts the right secret (200)', () => assert.equal(ok.status, 200));
  let log = await waitFor((l) => l.filter((e) => e.path.includes('/channels/9') && e.method === 'POST').length >= 1);
  const fetchReq = log.find((e) => e.method === 'GET');
  check('fetches messages with the bot token and limit capped at 100', () => { assert.ok(fetchReq); assert.equal(fetchReq.query.limit, '100'); });
  const gem = log.find((e) => e.path.startsWith('/gemini/'));
  check('calls Gemini with the key in a header and the model in the URL', () => {
    assert.ok(gem); assert.equal(gem.headers['x-goog-api-key'], 'test-gemini-key');
    assert.ok(gem.path.endsWith('/models/gemini-3.5-flash-lite:generateContent'));
  });
  const prompt = gem?.body?.contents?.[0]?.parts?.[0]?.text || '';
  check('Gemini prompt is the repo prompt with the transcript filled in (bots dropped, sorted)', () => {
    assert.ok(prompt.startsWith('SYSTEM CONTEXT:'));
    assert.ok(!prompt.includes('{{TRANSCRIPT}}'));
    assert.ok(prompt.includes('[10:00] ali: Morning team, agenda: demo launch and proposal.\n[10:05] ali: Agreed: we launch the demo on Monday.\n[10:12] Sara: Sara will send the client proposal by 2026-12-15.'));
    assert.ok(!prompt.includes('Summary bot ping'));
  });
  const summary = log.find((e) => e.method === 'POST' && e.path === '/discord/api/v10/channels/111111111111111111/messages');
  check('posts a summary embed to the channel', () => {
    const emb = summary?.body?.embeds?.[0];
    assert.ok(emb); assert.equal(emb.title, '📋 Meeting Notes — #standup');
    assert.equal(emb.fields[0].name, '🎯 Action Items (1)');
    assert.equal(emb.fields[3].value, '12 minutes');
  });
  const thread = log.find((e) => e.path.endsWith('/threads'));
  check('creates a thread on the summary message', () => { assert.ok(thread); assert.match(thread.body.name, /^Meeting notes \d{4}-\d{2}-\d{2}$/); });
  log = await waitFor((l) => l.some((e) => e.method === 'POST' && /\/channels\/9\d+\/messages$/.test(e.path)));
  const full = log.filter((e) => e.method === 'POST' && /\/channels\/9\d+\/messages$/.test(e.path));
  check('posts the full notes inside the thread (each part under 2,000 chars)', () => {
    assert.ok(full.length >= 1);
    for (const f of full) assert.ok(f.body.content.length <= 2000);
    assert.ok(full[0].body.content.includes('### 🎯 Action Items'));
    assert.ok(full[0].body.content.includes('Send the client proposal — **Sara** · 🔴 high · due 2026-12-15'));
  });

  // 3. Channel with only bot/system messages: no Gemini call, a short notice instead.
  await mockReset();
  await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bot-Secret': SECRET }, body: JSON.stringify(payload('222222222222222222')) });
  log = await waitFor((l) => l.some((e) => e.method === 'POST'));
  check('empty channel: posts a notice and does not call Gemini', () => {
    assert.ok(!log.some((e) => e.path.startsWith('/gemini/')));
    const note = log.find((e) => e.method === 'POST');
    assert.ok(note?.body?.content?.startsWith('📋 No messages to summarise'));
  });

  // 4. Invalid payload: the error workflow reports it to the error channel.
  await mockReset();
  await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bot-Secret': SECRET }, body: JSON.stringify({ ...payload('111111111111111111'), trigger_type: 'nope' }) });
  log = await waitFor((l) => l.some((e) => e.path.includes('444444444444444444')), 20000);
  check('invalid trigger_type: error workflow posts to the error channel', () => {
    const err = log.find((e) => e.path.includes('/channels/444444444444444444/messages'));
    assert.ok(err, 'no error message posted');
    assert.ok(err.body.content.includes('Invalid trigger_type'));
  });

  // 5. Digest workflow (Sheets read disabled, so it reports 0 meetings) runs end to end.
  await mockReset();
  await runWith(['execute', '--id=meetingNotesDigest'], { N8N_RUNNERS_BROKER_PORT: '5681' }).catch((e) => { results.push(['FAIL', 'digest execute: ' + e.message.slice(-1500)]); });
  log = await mockLog();
  check('digest workflow: calls Gemini with the digest prompt and posts to the digest channel', () => {
    const g = log.find((e) => e.path.startsWith('/gemini/'));
    assert.ok(g?.body?.contents?.[0]?.parts?.[0]?.text.includes('WEEKLY DIGEST'));
    const post = log.find((e) => e.path.includes('/channels/333333333333333333/messages'));
    assert.ok(post?.body?.content?.startsWith('🗞 **Weekly Digest**'));
  });
  if (results.some(([s]) => s === 'FAIL')) console.log('\n--- n8n output (tail) ---\n' + n8nOut.slice(-4000));
} finally {
  n8n?.kill('SIGTERM');
  mock.kill('SIGTERM');
}

for (const [s, name] of results) console.log(`${s}  ${name}`);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
