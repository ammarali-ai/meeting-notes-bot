import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildFullNotesMarkdown,
  buildSummaryEmbed,
  type MeetingNotes,
} from '../src/services/embedBuilder';

const root = join(__dirname, '..', '..');

const notes: MeetingNotes = {
  summary: 'The team agreed the launch plan.',
  key_topics: ['launch'],
  action_items: Array.from({ length: 7 }, (_, i) => ({
    task: `Task ${i + 1}`,
    owner: 'Sara',
    due_date: '2026-12-20',
    priority: 'high' as const,
  })),
  decisions: [{ decision: 'Launch on Monday', rationale: 'team ready', decided_by: 'Ali' }],
  open_questions: [],
  next_meeting: null,
  sentiment: 'productive',
  participants: ['Sara', 'Ali'],
  duration_estimate: '30 min',
};

test('summary embed shows at most 5 action items but counts all of them', () => {
  const e = buildSummaryEmbed('standup', notes).toJSON();
  const items = e.fields?.find((f) => f.name.startsWith('🎯'));
  assert.ok(items);
  assert.equal(items.name, '🎯 Action Items (7)');
  assert.equal(items.value.split('\n').length, 5);
});

test('summary embed truncates a long summary to 300 characters', () => {
  const e = buildSummaryEmbed('standup', { ...notes, summary: 'x'.repeat(1000) }).toJSON();
  assert.equal(e.description?.length, 300);
  assert.ok(e.description?.endsWith('…'));
});

test('full notes include every action item and skip empty sections', () => {
  const md = buildFullNotesMarkdown('standup', notes);
  assert.ok(md.includes('| Task 7 | Sara |'));
  assert.ok(md.includes('1. Launch on Monday (team ready) — _Ali_'));
  assert.ok(!md.includes('Open Questions'));
  assert.ok(!md.includes('Next Meeting'));
});

test('Gemini output schema and the MeetingNotes interface list the same required fields', () => {
  const schema = JSON.parse(
    readFileSync(join(root, 'gemini', 'schemas', 'meeting_output_schema.json'), 'utf8'),
  ) as { required: string[] };
  const optionalInInterface = ['next_meeting'];
  const interfaceKeys = Object.keys(notes).filter((k) => !optionalInInterface.includes(k));
  assert.deepEqual([...schema.required].sort(), interfaceKeys.sort());
});

test('n8n workflows send the Gemini key in a header, never in the URL', () => {
  for (const file of ['meeting_notes_main.json', 'scheduled_digest.json']) {
    const raw = readFileSync(join(root, 'n8n', 'workflows', file), 'utf8');
    assert.ok(!/generateContent\?key=/.test(raw), `${file} puts the key in the URL`);
    assert.ok(raw.includes('x-goog-api-key'), `${file} has no x-goog-api-key header`);
  }
});

test('n8n workflow files are up to date with n8n/build_workflows.py and the prompt files', () => {
  // Re-render in Python and compare, so a prompt edit can't silently drift from the workflows.
  const { execFileSync } = require('node:child_process') as typeof import('node:child_process');
  const script = [
    'import importlib.util, json, sys',
    `spec = importlib.util.spec_from_file_location("b", ${JSON.stringify(join(root, 'n8n', 'build_workflows.py'))})`,
    'm = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
    'json.dump(m.render(), sys.stdout)',
  ].join('\n');
  const rendered = JSON.parse(execFileSync('python3', ['-c', script], { encoding: 'utf8' })) as Record<string, string>;
  for (const [name, text] of Object.entries(rendered)) {
    const onDisk = readFileSync(join(root, 'n8n', 'workflows', name), 'utf8');
    assert.equal(onDisk, text, `${name} is stale: run python n8n/build_workflows.py`);
  }
});
