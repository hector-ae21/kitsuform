import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAddress } from '../src/gitlab/address.js';
import { createClient } from '../src/gitlab/client.js';
import { GitLabError } from '../src/gitlab/errors.js';
import type { ClientOptions } from '../src/types/index.js';
import { TOKEN } from './support/fake-gitlab.js';
import type { FakeGitLab } from './support/fake-gitlab.js';
import { assertNoSecrets, fakeGitLab } from './support/harness.js';

function client(fake: FakeGitLab, options: Partial<ClientOptions> = {}) {
  const waits: number[] = [];
  const reader = createClient({
    address: parseAddress(fake.url, 'test'),
    token: TOKEN,
    sleep: async (milliseconds) => waits.push(milliseconds),
    random: () => 0,
    ...options,
  });
  return { reader, waits };
}

async function world(): Promise<FakeGitLab> {
  const fake = await fakeGitLab();
  fake.group('g');
  for (const name of ['a', 'b', 'c']) fake.project(`g/${name}`);
  fake.pageSize = 1;
  return fake;
}

const list = '/groups/g/projects';

async function failure(work: Promise<unknown>): Promise<GitLabError> {
  try {
    await work;
  } catch (error) {
    assert.ok(error instanceof GitLabError, String(error));
    assertNoSecrets(error.message);
    return error;
  }
  assert.fail('the request succeeded');
}

test('follows Link headers over three pages, keeping the query', async () => {
  const fake = await world();
  const items = await client(fake).reader.getAll(list, { include_subgroups: true });
  assert.equal(items.length, 3);
  assert.equal(fake.requests.length, 3);
  assert.ok(fake.requests.every((entry) => entry.query.get('include_subgroups') === 'true'));
  assert.ok(fake.requests.every((entry) => entry.query.get('per_page') === '100'));
});

test('reads once more when the total differs, then fails', async () => {
  const fake = await world();
  fake.pageSize = 100;
  const short = { status: 200, body: [{}], headers: { 'x-total': '2' } };
  fake.force = (_request, count) => (count === 1 ? short : undefined);
  assert.equal((await client(fake).reader.getAll(list)).length, 3);
  assert.equal(fake.requests.length, 2);

  fake.force = () => short;
  const error = await failure(client(fake).reader.getAll(list));
  assert.match(error.message, /changed while it was read/);
});

test('does not send the token to a next page elsewhere', async () => {
  const fake = await world();
  const other = await fakeGitLab();
  for (const target of [`${other.url}/api/v4${list}?page=2`, `${fake.url}/elsewhere`]) {
    fake.force = () => ({
      status: 200,
      body: [],
      headers: { link: `<${target}>; rel="next"` },
    });
    const error = await failure(client(fake).reader.getAll(list));
    assert.equal(error.kind, 'protocol');
  }
  assert.equal(other.requests.length, 0);
});

test('a next page that repeats is an error', async () => {
  const fake = await world();
  fake.force = () => ({
    status: 200,
    body: [],
    headers: { link: `<${fake.url}/api/v4${list}?per_page=100>; rel="next"` },
  });
  assert.match((await failure(client(fake).reader.getAll(list))).message, /do not end/);
});

test('retries 429 and 5xx, honoring Retry-After up to a minute', async () => {
  const fake = await world();
  const statuses = [429, 503, 500];
  const headers: Record<string, string>[] = [
    { 'retry-after': '3600' },
    { 'retry-after': new Date(Date.now() - 1000).toUTCString() },
    { 'retry-after': 'soon' },
  ];
  fake.force = (_request, count) =>
    count > 3 ? undefined : { status: statuses[count - 1]!, headers: headers[count - 1]! };
  const { reader, waits } = client(fake);
  await reader.get('/metadata');
  assert.deepEqual(waits, [60_000, 0, 1000]);
});

test('gives up after four attempts and does not retry other errors', async () => {
  const fake = await world();
  for (const [status, kind, attempts] of [
    [502, 'unavailable', 4],
    [429, 'rate-limit', 4],
    [501, 'unavailable', 1],
    [401, 'auth', 1],
    [403, 'forbidden', 1],
    [404, 'not-found', 1],
    [400, 'invalid', 1],
    [301, 'moved', 1],
  ] as const) {
    fake.requests.length = 0;
    fake.force = () => ({ status, headers: { location: 'https://elsewhere.example' } });
    const error = await failure(client(fake).reader.get('/metadata', { a: 1 }));
    assert.equal(error.kind, kind);
    assert.equal(error.path, '/metadata');
    assert.equal(fake.requests.length, attempts, `HTTP ${status}`);
  }
});

test('shows the message of GitLab capped, escaped and without the token', async () => {
  const fake = await world();
  for (const body of [
    { message: `\u001b[2J ${TOKEN} ${'x'.repeat(500)}` },
    { error: { detail: TOKEN } },
  ]) {
    fake.force = () => ({ status: 400, body });
    const error = await failure(client(fake).reader.get('/metadata'));
    assert.ok(!error.message.includes('\u001b'));
    assert.ok(error.message.length < 400);
  }
  fake.force = () => ({ status: 200, body: 'not json' });
  assert.equal((await failure(client(fake).reader.get('/metadata'))).kind, 'protocol');
  fake.force = () => ({ status: 200, body: {} });
  assert.equal((await failure(client(fake).reader.getAll(list))).kind, 'protocol');
});

test('a timeout and a refused connection are retried and reported', async () => {
  const slow = await fakeGitLab();
  const { createServer } = await import('node:http');
  const silent = createServer(() => {});
  await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
  const { port } = silent.address() as { port: number };
  const late = client(slow, {
    address: parseAddress(`http://127.0.0.1:${port}`, 'test'),
    timeoutMs: 20,
  });
  assert.match((await failure(late.reader.get('/metadata'))).message, /timed out/);
  assert.deepEqual(late.waits, [250, 500, 1000]);
  silent.closeAllConnections();
  await new Promise((resolve) => silent.close(resolve));

  const refused = client(slow, { address: parseAddress(`http://127.0.0.1:${port}`, 'test') });
  assert.match((await failure(refused.reader.get('/metadata'))).message, /ECONNREFUSED/);
});

test('keeps to the concurrency limit and to a path prefix', async () => {
  const fake = await fakeGitLab('/gitlab');
  let active = 0;
  let most = 0;
  const { createServer } = await import('node:http');
  const server = createServer((_request, response) => {
    most = Math.max(most, ++active);
    setTimeout(() => {
      active -= 1;
      response.end('{}');
    }, 10);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  const limited = client(fake, {
    address: parseAddress(`http://127.0.0.1:${port}`, 'test'),
    concurrency: 2,
  });
  await Promise.all(Array.from({ length: 7 }, () => limited.reader.get('/metadata')));
  assert.equal(most, 2);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));

  await client(fake).reader.get('/metadata');
  assert.equal(fake.requests.at(-1)?.path, '/metadata');
});

test('only https, or http on the loopback, without credentials', () => {
  assert.equal(parseAddress('https://H.example:443/gitlab/', 't').base, 'https://h.example/gitlab');
  assert.equal(parseAddress('http://[::1]:80', 't').base, 'http://[::1]');
  assert.equal(parseAddress('http://localhost:8', 't').base, 'http://localhost:8');
  for (const bad of [
    'http://gitlab.example',
    'https://u:p@gitlab.example',
    'https://gitlab.example?a=1',
    'https://gitlab.example#x',
    'gitlab.example',
  ]) {
    assert.throws(
      () => parseAddress(bad, 't'),
      (error: Error) => !error.message.includes('u:p'),
    );
  }
});
