import fs from 'fs';
import path from 'path';
import { DEFAULT_ARTIFACTS, RELOCATED_ARTIFACT_LINKS } from './defaultArtifactsData';

const ROOT = path.resolve(__dirname, '..', '..');
const BLOB_PREFIX = 'https://github.com/CPAtoCybersecurity/csf_profile/blob/main/';

// Issue #205: seeded artifacts linked to commit URLs. Those links still open, but they show a
// commit diff instead of the document. Every seeded artifact with a link should point at a file
// that is in this repo.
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

describe('downloadable templates', () => {
  test.each([
    'GET_THE_SPREADSHEETS/JIRA-Artifacts.csv',
    'GET_THE_NOTION_TEMPLATE/artifacts.csv',
    'GET_THE_NOTION_TEMPLATE/CSF_Wiki/CSF_Wiki/artifacts 319a5850299596735f276af0be1f2c6b.csv'
  ])('%s has no replaced link', file => {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    expect(Object.keys(RELOCATED_ARTIFACT_LINKS).filter(link => text.includes(link))).toEqual([]);
  });
});
