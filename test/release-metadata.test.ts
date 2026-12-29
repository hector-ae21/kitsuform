import assert from 'node:assert/strict';
import { test } from 'node:test';

const script = new URL('../../scripts/release-metadata.mjs', import.meta.url).href;
const { imageTags } = (await import(script)) as {
  readonly imageTags: (version: string, published: readonly string[]) => string[];
};

test('an image takes the tags of the lines its version is the highest of', () => {
  const published = ['1.1.2', '1.2.0', '1.10.0', '2.0.0', '3.0.0-beta.1'];
  const cases: [string, string[]][] = [
    ['2.1.0', ['2.1.0', '2.1', '2', 'latest']],
    ['2.0.0', ['2.0.0', '2.0', '2', 'latest']],
    ['1.11.0', ['1.11.0', '1.11', '1']],
    ['1.2.1', ['1.2.1', '1.2']],
    ['1.1.1', ['1.1.1']],
  ];
  for (const [version, tags] of cases) assert.deepEqual(imageTags(version, published), tags);
});
