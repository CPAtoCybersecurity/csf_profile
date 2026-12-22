import fs from 'fs';
import path from 'path';
import { DEFAULT_ARTIFACTS } from './defaultArtifactsData';

const ROOT = path.resolve(__dirname, '..', '..');
const BLOB_PREFIX = 'https://github.com/CPAtoCybersecurity/csf_profile/blob/main/';

// Issue #205: seeded artifacts linked to commit URLs. Those commits are not reachable from main,
// and they say nothing about where the evidence lives now. Every seeded artifact with a link
// should point at a file that is in this repo.
describe('DEFAULT_ARTIFACTS links', () => {
  test('every seeded artifact with a link points at a file that exists in this repo', () => {
    const unresolved = DEFAULT_ARTIFACTS.map(a => a.link).filter(
      link =>
        Boolean(link) &&
        (!link.startsWith(BLOB_PREFIX) ||
          !fs.existsSync(path.join(ROOT, decodeURIComponent(link.slice(BLOB_PREFIX.length)))))
    );
    expect(unresolved).toEqual([]);
  });
});
