/**
 * Community issues #354, #355, and #357.
 *
 * #354 — assessments can be renamed from the list and from an open assessment.
 * #355 — Back from an evaluation returns to the view the item was opened from.
 * #357 — Artifacts can be searched by name and assignee.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Assessments from './Assessments';
import Artifacts from './Artifacts';
import useAssessmentsStore from '../stores/assessmentsStore';
import useRequirementsStore from '../stores/requirementsStore';
import useArtifactStore from '../stores/artifactStore';
import useUserStore from '../stores/userStore';
import useCSFStore from '../stores/csfStore';

jest.mock('react-markdown', () => function ReactMarkdown({ children }) {
  return <div>{children}</div>;
});
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));

const ASSESSMENT = {
  id: 'ASM-354',
  name: 'Q3 CSF Baseline',
  description: 'Baseline evaluation',
  scopeType: 'requirements',
  scoringScale: 10,
  externalTracking: null,
  year: 2026,
  users: [],
  platforms: [],
  scopeIds: ['GV.OC-01', 'PR.AA-01'],
  frameworkFilter: null,
  status: 'Not Started',
  createdDate: '2026-01-01T00:00:00.000Z',
  lastModified: '2026-01-01T00:00:00.000Z',
  observations: {}
};

const REQUIREMENTS = [
  {
    id: 'GV.OC-01',
    subcategoryId: 'GV.OC-01',
    function: 'GOVERN (GV)',
    category: 'Organizational Context (GV.OC)',
    frameworkId: 'nist-csf'
  },
  {
    id: 'PR.AA-01',
    subcategoryId: 'PR.AA-01',
    function: 'PROTECT (PR)',
    category: 'Identity Management (PR.AA)',
    frameworkId: 'nist-csf'
  }
];

const renderAssessments = () => render(
  <MemoryRouter initialEntries={['/assessments']}>
    <Assessments />
  </MemoryRouter>
);

beforeEach(() => {
  window.localStorage.clear();
  useAssessmentsStore.setState({
    assessments: [ASSESSMENT],
    currentAssessmentId: null
  });
  useRequirementsStore.setState({ requirements: REQUIREMENTS });
});

describe('Issue #354 — rename an assessment', () => {
  test('renaming from the list updates the stored name', () => {
    renderAssessments();

    fireEvent.click(screen.getByTitle('Rename assessment'));
    fireEvent.change(screen.getByLabelText('Assessment name'), {
      target: { value: 'FY26 Annual Assessment' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(useAssessmentsStore.getState().assessments[0].name).toBe('FY26 Annual Assessment');
    expect(screen.getByRole('link', { name: 'FY26 Annual Assessment' })).toBeInTheDocument();
  });

  test('an empty rename is refused and the original name stays', () => {
    renderAssessments();

    fireEvent.click(screen.getByTitle('Rename assessment'));
    fireEvent.change(screen.getByLabelText('Assessment name'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(useAssessmentsStore.getState().assessments[0].name).toBe('Q3 CSF Baseline');
  });
});

describe('Issue #355 — Back returns to the view the item was opened from', () => {
  test('opening an item from the scope list and pressing Back returns to scope', () => {
    renderAssessments();

    fireEvent.click(screen.getByRole('link', { name: 'Q3 CSF Baseline' }));
    expect(screen.getByText(/Define scope/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('GV.OC-01'));
    expect(screen.getByRole('button', { name: /Back/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));

    expect(screen.getByText(/Define scope/i)).toBeInTheDocument();
    expect(screen.queryByText(/evaluations$/i)).not.toBeInTheDocument();
  });
});

describe('Issue #357 — search artifacts by name and assignee', () => {
  const ARTIFACTS = [
    { id: 1, artifactId: 'AR-1', name: 'Access Review Export', type: 'Document', status: 'ACTIVE', assigneeId: 1, assessmentId: null, linkedSubcategoryIds: [] },
    { id: 2, artifactId: 'AR-2', name: 'Firewall Ruleset', type: 'Document', status: 'ACTIVE', assigneeId: 2, assessmentId: null, linkedSubcategoryIds: [] },
    { id: 3, artifactId: 'AR-3', name: 'Backup Test Log', type: 'Document', status: 'ACTIVE', assigneeId: null, assessmentId: null, linkedSubcategoryIds: [] }
  ];

  beforeEach(() => {
    window.localStorage.setItem('hasDownloaded', 'true');
    window.localStorage.setItem('artifacts', JSON.stringify(ARTIFACTS));
    useCSFStore.setState({ data: [] });
    useAssessmentsStore.setState({ assessments: [], currentAssessmentId: null });
    useArtifactStore.setState({ artifacts: ARTIFACTS });
    useUserStore.setState({
      users: [
        { id: 1, name: 'Nadia.Khan' },
        { id: 2, name: 'Chris.Magann' }
      ]
    });
  });

  const renderArtifacts = () => render(
    <MemoryRouter initialEntries={['/artifacts']}>
      <Artifacts />
    </MemoryRouter>
  );

  test('searching by artifact name hides non-matching rows', () => {
    renderArtifacts();

    fireEvent.change(screen.getByLabelText('Search artifacts by name or assignee'), {
      target: { value: 'Firewall' }
    });

    expect(screen.getByText('Firewall Ruleset')).toBeInTheDocument();
    expect(screen.queryByText('Access Review Export')).not.toBeInTheDocument();
    expect(screen.queryByText('Backup Test Log')).not.toBeInTheDocument();
  });

  test('searching by assignee name finds that person\'s artifacts', () => {
    renderArtifacts();

    fireEvent.change(screen.getByLabelText('Search artifacts by name or assignee'), {
      target: { value: 'Nadia' }
    });

    expect(screen.getByText('Access Review Export')).toBeInTheDocument();
    expect(screen.queryByText('Firewall Ruleset')).not.toBeInTheDocument();
  });

  test('assignee search still matches when the saved id is a string', () => {
    const stringIdArtifacts = ARTIFACTS.map(artifact => (
      artifact.id === 1 ? { ...artifact, assigneeId: '1' } : artifact
    ));
    window.localStorage.setItem('artifacts', JSON.stringify(stringIdArtifacts));
    useArtifactStore.setState({ artifacts: stringIdArtifacts });

    renderArtifacts();

    fireEvent.change(screen.getByLabelText('Search artifacts by name or assignee'), {
      target: { value: 'Nadia' }
    });

    expect(screen.getByText('Access Review Export')).toBeInTheDocument();
    expect(screen.queryByText('Firewall Ruleset')).not.toBeInTheDocument();
  });
});
