/* eslint-disable no-script-url -- unsafe URLs are what these tests are about */
import {
  MAX_IMPORT_ROWS,
  TITLE_MAX_LENGTH,
  checkLink,
  describeCounts,
  normalizeLinks,
  parseLinks
} from './grcLinks';

const good = { subcategoryId: 'PR.AA-05', type: 'control', title: 'Least privilege', url: 'https://grc.example.com/c/6', note: '' };

const UNSAFE = [
  'javascript:alert(1)',
  ' JaVaScRiPt:alert(1)',
  'java\nscript:alert(1)',
  'data:text/html,<script>1</script>',
  'vbscript:msgbox(1)',
  'file:///etc/passwd',
  'ftp://grc.example.com/a',
  'blob:https://grc.example.com/1',
  '//grc.example.com/a',
  '/controls/6',
  'grc.example.com/a',
  'https://'
];

const WITH_CREDENTIALS = [
  'https://user:pass@grc.example.com/c/6',
  'https://user@grc.example.com/c/6',
  'https://:pass@grc.example.com/c/6',
  'HTTP://us%65r:p%40ss@grc.example.com/',
  'https:\\\\user:pass@grc.example.com/c/6'
];

describe('checkLink', () => {
  test('cleans what was typed', () => {
    expect(checkLink({ subcategoryId: ' pr.aa-05 ', type: 'Controls', title: '  Least \n privilege ', url: ' HTTPS://GRC.example.com/c/6 ', note: ' x ' }).link)
      .toEqual({ ...good, note: 'x' });
  });

  test.each(UNSAFE)('rejects the URL %p', (url) => {
    expect(checkLink({ ...good, url })).toEqual({ field: 'url', error: expect.stringContaining('https://') });
  });

  test.each(WITH_CREDENTIALS)('rejects the user name or password in %p', (url) => {
    expect(checkLink({ ...good, url })).toEqual({ field: 'url', error: 'Remove the user name and password from the URL' });
  });

  test.each(['https://grc.example.com/@user', 'https://grc.example.com/?owner=a:b@example.com'])('accepts an @ after the host, as in %p', (url) => {
    expect(checkLink({ ...good, url }).link).toEqual({ ...good, url });
  });

  test.each([
    ['subcategoryId', '', 'missing'],
    ['subcategoryId', 'PR.AA', 'Not a CSF 2.0'],
    ['subcategoryId', 'PR.AA-99', 'Not a CSF 2.0'],
    ['type', 'Policy', 'Control, Document or Test'],
    ['type', undefined, 'Control, Document or Test'],
    ['title', '  ', 'Enter a title'],
    ['title', 'x'.repeat(TITLE_MAX_LENGTH + 1), 'longer'],
    ['url', '', 'Enter a URL'],
    ['url', `https://grc.example.com/${'x'.repeat(2048)}`, 'longer']
  ])('names %s when it is %p', (field, value, message) => {
    expect(checkLink({ ...good, [field]: value })).toEqual({ field, error: expect.stringContaining(message) });
  });
});

describe('normalizeLinks', () => {
  test('keeps good links as they are', () => {
    const links = [{ id: 'a', ...good }, { id: 'b', ...good, type: 'test' }];
    expect(normalizeLinks(links)).toEqual(links);
  });

  test('drops unsafe, unknown and repeated links, and junk', () => {
    const bad = [...UNSAFE, ...WITH_CREDENTIALS].map((url, i) => ({ id: `u${i}`, ...good, url }));
    expect(normalizeLinks([
      ...bad, null, 'junk', 7,
      { id: 'a', ...good },
      { id: 'b', ...good, title: 'Same URL again' },
      { id: 'c', ...good, subcategoryId: 'XX.YY-01' },
      { id: 'd', ...good, type: 'policy' }
    ])).toEqual([{ id: 'a', ...good }]);
    expect(normalizeLinks('junk')).toEqual([]);
  });

  test('gives missing and repeated ids a new one, and a missing title the host name', () => {
    const [first, second] = normalizeLinks([
      { id: 'a', ...good },
      { id: 'a', ...good, type: 'test', title: 7, extra: 'dropped' }
    ]);
    expect(first.id).toBe('a');
    expect(second).toEqual({ id: expect.stringMatching(/.{36}/), ...good, type: 'test', title: 'grc.example.com' });
  });
});

test('counts are described in words', () => {
  expect(describeCounts([good, { ...good, type: 'test' }, good])).toBe('2 controls, 1 test');
});

describe('parseLinks', () => {
  const summary = (text, existing) => parseLinks(text, existing).rows.map(({ row, status, reason }) => [row, status, reason]);

  test('reads rows in order without a header, and keeps commas inside quotes', () => {
    const { error, rows } = parseLinks('PR.AA-05,Control,"Least privilege, reviewed",https://grc.example.com/c/6\nGV.PO-01,document,Policy,http://docs.example.com/p,Annual');
    expect(error).toBeNull();
    expect(rows.map((r) => r.link)).toEqual([
      { ...good, title: 'Least privilege, reviewed' },
      { subcategoryId: 'GV.PO-01', type: 'document', title: 'Policy', url: 'http://docs.example.com/p', note: 'Annual' }
    ]);
  });

  test('reads columns by name in any order, with a byte order mark and extra columns', () => {
    const { rows } = parseLinks('\uFEFFURL,Owner,Title,Subcategory ID,Type\r\nhttps://grc.example.com/c/6,Dana,Least privilege,PR.AA-05,Control\r\n');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ row: 2, status: 'ready', link: good });
  });

  test('reads cells copied from a spreadsheet, and semicolons', () => {
    expect(parseLinks('PR.AA-05\tControl\tLeast, privilege\thttps://grc.example.com/c/6').rows[0].link.title).toBe('Least, privilege');
    expect(parseLinks('PR.AA-05;Control;Least privilege;https://grc.example.com/c/6').rows[0].link).toEqual(good);
  });

  test('reports each rejected and duplicate row under its own number', () => {
    const text = [
      'Subcategory ID,Type,Title,URL',
      'PR.AA-05,Control,New,https://grc.example.com/c/7',
      '',
      'PR.AA-05,Control,Again,https://GRC.example.com/c/7',
      'PR.AA-05,Control,Known,https://grc.example.com/c/6',
      'PR.AA-05,Test,Other type,https://grc.example.com/c/6',
      'PR.AA-05,Control,Bad,javascript:alert(1)',
      'PR.AA-77,Control,Bad,https://grc.example.com/c/8',
      'PR.AA-05,Control,Short',
      'PR.AA-05,Control,Signed in,https://user:pass@grc.example.com/c/9'
    ].join('\n');
    expect(summary(text, [{ id: 'a', ...good }])).toEqual([
      [2, 'ready', null],
      [4, 'duplicate', 'Repeats row 2'],
      [5, 'duplicate', 'Already linked'],
      [6, 'ready', null],
      [7, 'rejected', expect.stringContaining('https://')],
      [8, 'rejected', 'Not a CSF 2.0 subcategory ID'],
      [9, 'rejected', 'Enter a URL'],
      [10, 'rejected', 'Remove the user name and password from the URL']
    ]);
  });

  test('rejects a row whose quotation mark never closes', () => {
    const rows = summary('PR.AA-05,Control,Fine,https://grc.example.com/1\nPR.AA-05,Control,"Open,https://grc.example.com/2\nPR.AA-05,Control,Lost,https://grc.example.com/3');
    expect(rows[0][1]).toBe('ready');
    expect(rows.slice(1)).toEqual([[2, 'rejected', 'Check the quotation marks']]);
  });

  test('explains a header with a column missing, and too many rows', () => {
    expect(parseLinks('Subcategory ID,Type,Title\nPR.AA-05,Control,x')).toEqual({ error: 'The header row has no URL column.', rows: [] });
    const many = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `PR.AA-05,Control,x,https://grc.example.com/${i}`).join('\n');
    expect(parseLinks(many).error).toContain(`${MAX_IMPORT_ROWS}`);
  });

  test('has nothing to say about blank text', () => {
    expect(parseLinks(' \n ')).toEqual({ error: null, rows: [] });
  });
});
