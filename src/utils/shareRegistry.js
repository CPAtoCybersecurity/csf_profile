/**
 * Share-export disposition registry — the single home of the invariant
 * "share exports carry no private or derived-private data."
 *
 * Every field that can appear in a share export is DECLARED here with a
 * disposition. buildShareableExport (dataExport.js) is a mechanical fold over
 * these specs: a field that is not declared does not serialize, in either
 * share mode. That inverts the historical fail-open default (serialize whole
 * stores, subtract known-private fields), which produced four separate leaks —
 * artifacts.link, the user directory, quarter metricId linkage, and derived
 * tailored text — each found only when an adjacent issue walked past it.
 *
 * Enforcement is two-ended (see shareRegistry.test.js):
 *  - appearance test: state built through the real producers is walked and
 *    every field path must be declared here — a NEW field is a red test at
 *    commit time, not a silent leak later;
 *  - conformance test: the production share output is checked against each
 *    declared disposition, in both modes.
 * Complete backups (exportAllDataJSON) are wholesale by design and do not
 * consult this registry; the own-data CSV/JSON exports are the documented
 * exception in PRIVATE_DATA.md ("Own-data exports are NOT scrubbed").
 *
 * Dispositions (leaf):
 *  - SHARE       rides the share export verbatim
 *  - OMIT        key never present in share output (deleted, not emptied —
 *                restore applies every section/key present, so an emptied
 *                value would overwrite the receiving install's own data)
 *  - EMPTY_STRING / EMPTY_LIST
 *                key present but neutralized ('' / []) when the source has it
 *  - REBUILD_EXTERNAL_TRACKING
 *                externalTracking is rebuilt (never spread) so legacy keys —
 *                v11 systemName, the interim array shape — cannot survive
 *  - STRIP_IF_EXCLUDED_METRIC
 *                quarter metricId is removed when it names a metric the share
 *                dropped (linkage-token strip), kept otherwise
 *  - KEEP_ATTACHED_NAMES
 *                an artifact's former names are cut to the ones a shared
 *                evaluation still uses, so a name nobody uses never leaks
 * A leaf may be a single disposition (same in both modes) or
 * { default, includePrivate }.
 *
 * Container nodes: { kind: 'struct', fields } (allow-list fold),
 * { kind: 'map', of } (keyed collection, e.g. observations, quarters),
 * { kind: 'list', of } (array of records).
 */

import { licenseIsRestricted } from './metricsImport';
import { pristineProcedureText } from './procedureBank';
import { expandProcedureText } from './platformBank';

export const SHARE = 'share';
export const OMIT = 'omit';
export const EMPTY_STRING = 'empty-string';
export const EMPTY_LIST = 'empty-list';
export const REBUILD_EXTERNAL_TRACKING = 'rebuild-external-tracking';
export const STRIP_IF_EXCLUDED_METRIC = 'strip-if-excluded-metric';
export const KEEP_ATTACHED_NAMES = 'keep-attached-names';

const struct = (fields) => ({ kind: 'struct', fields });
const map = (of) => ({ kind: 'map', of });
const list = (of) => ({ kind: 'list', of });

/**
 * Swap tailored procedures back to the pristine community version. The org
 * profile is excluded from share exports, but tailoring BAKES profile facts
 * (org name, systems, crown-jewel references) into observation text — a
 * derived leak path. Provenance (procedureSource.bankId) makes the fix
 * deterministic: shared copies get the untailored community markdown. If the
 * source cannot be resolved, the text is dropped entirely — never leaked.
 * Resolution goes through pristineProcedureText (plan §5 C1's ONE named
 * function): it REPLAYS the recorded composition recipe when the source
 * carries one and falls back to the positive legacy match otherwise. A
 * tailored source carrying a bank label this build does not recognize drops
 * to '' rather than shipping community markdown under a foreign label (the
 * fail-closed fallback lives inside pristineProcedureText; flag-resetting
 * stays HERE, in the caller). Registry-owned so the pristine rule has
 * exactly one home; applied as the observation record transform in default
 * share mode.
 */
export const pristineObservation = (obs) => {
  if (!obs?.procedureSource?.tailored) return obs;
  return {
    ...obs,
    testProcedures: pristineProcedureText(obs.procedureSource),
    procedureSource: { ...obs.procedureSource, tailored: false, modified: false }
  };
};

/**
 * Expansion-on-export (plan §7 R-3, ratified default): a share export is the
 * distributed artifact, so a receiving install must never depend on corpus
 * presence or version. Observations carrying platform references have their
 * testProcedures EXPANDED through the single choke point — trunk + addendum
 * text + attribution (an unresolvable ref expands to its explicit
 * placeholder); the references themselves are consumed by the expansion and
 * never ride a share export (their field disposition below is OMIT in both
 * modes). Complete backups are wholesale by design and carry references
 * verbatim. Observations with no platform entries pass through untouched —
 * the pre-platform share output stays byte-identical (golden-pinned).
 */
const expandObservationForShare = (obs) => {
  if (!Array.isArray(obs?.platformProcedures) || obs.platformProcedures.length === 0) return obs;
  return { ...obs, testProcedures: expandProcedureText(obs) };
};

const QUARTER = struct({
  actualScore: SHARE,
  targetScore: SHARE,
  observations: SHARE,
  observationDate: SHARE,
  testingStatus: SHARE,
  examine: SHARE,
  interview: SHARE,
  test: SHARE,
  metricId: STRIP_IF_EXCLUDED_METRIC
});

const OBSERVATION = struct({
  auditorId: SHARE, // opaque ref; the directory itself is omitted below
  testProcedures: SHARE, // pristine transform (above) already ran in default mode
  procedureSource: struct({
    bank: SHARE,
    bankId: SHARE,
    bankVersion: SHARE,
    attachedAt: SHARE,
    modified: SHARE,
    tailored: SHARE,
    // License metadata stamped at attach for licensed bank content
    // (licenseClass.js licenseProvenance). MANDATORY-if-parent-present:
    // a share export is redistribution, so when licensed text ships, its
    // attribution block must ship with it — SHARE here, and the
    // licenseAttribution suite pins that the production fold carries the
    // block byte-equal in BOTH modes. Nothing in this struct is private:
    // it names public upstream sources, never org data.
    license: SHARE,
    licenseClass: SHARE,
    licenseObligations: struct({
      attribution: SHARE,
      changeIndication: SHARE,
      noDerivatives: SHARE,
      noticeText: SHARE
    }),
    attribution: struct({
      attributionText: SHARE,
      sourceUrl: SHARE,
      licenseUrl: SHARE,
      retrievedAt: SHARE,
      upstream: struct({
        repo: SHARE,
        sha: SHARE,
        path: SHARE
      })
    }),
    // Composition recipe recorded at attach (plan §7 R-6): the trunk entry
    // plus one platform-ref entry per addendum reference. Public pointers
    // only — bank/corpus identities, policy ids, content hashes — never org
    // data, so it rides shares in both modes: it is what tells a receiving
    // install what an expanded procedure was composed FROM.
    components: list(
      struct({
        kind: SHARE,
        bank: SHARE,
        bankId: SHARE,
        bankVersion: SHARE,
        corpusId: SHARE,
        corpusVersion: SHARE,
        policyId: SHARE,
        contentHash: SHARE
      })
    )
  }),
  // Platform addendum references / copy-on-write forks (plan §7 R-3).
  // OMIT in BOTH modes: expansion-on-export already folded their text into
  // testProcedures above, so shipping the refs too would make a receiving
  // install double-render them. Complete backups (wholesale by design)
  // carry them verbatim; the recipe in procedureSource.components preserves
  // the lineage on shares.
  platformProcedures: OMIT,
  linkedArtifacts: SHARE,
  linkedFindings: SHARE,
  linkedControls: SHARE,
  externalLinks: { default: EMPTY_LIST, includePrivate: SHARE }, // #288 internal hosts/paths
  remediation: struct({
    ownerId: SHARE,
    actionPlan: SHARE,
    dueDate: SHARE
  }),
  jiraKey: SHARE, // Jira-importer field; named residual, rides shares today
  quarters: map(QUARTER),
  // Pre-quarterly (v0) legacy shape. Still readable by the dormant migration
  // path, so old records may carry these. SHARE preserves long-standing
  // behavior; candidates for OMIT in a deliberate follow-up, not silently.
  actualScore: SHARE,
  targetScore: SHARE,
  observations: SHARE,
  observationDate: SHARE,
  testingStatus: SHARE,
  assessmentMethods: SHARE,
  score: SHARE
});

const ASSESSMENT = struct({
  id: SHARE,
  name: SHARE,
  description: SHARE,
  scopeType: SHARE,
  scoringScale: SHARE,
  externalTracking: { default: REBUILD_EXTERNAL_TRACKING, includePrivate: SHARE },
  year: SHARE,
  users: SHARE, // roster of { userId, role } pairs — opaque ids, no PII
  // Per-assessment platform selection (plan PR-6). SHARE is honest, not a
  // leak: the field is DERIVED from attached platform checks (never raw chip
  // state), and a share that carries any addendum already names its platform
  // in the expanded header — so the field only exists where the share body
  // discloses the same fact. An assessment with zero addenda has [].
  platforms: SHARE,
  scopeIds: SHARE,
  frameworkFilter: SHARE,
  status: SHARE,
  createdDate: SHARE,
  lastModified: SHARE,
  observations: map(OBSERVATION),
  jiraKey: SHARE,
  // Pack lineage tokens. In default mode pack assessments are filtered out
  // whole, so these ride only under includePrivate (and on tampered records —
  // preserving today's behavior).
  source: SHARE,
  packSlug: SHARE,
  packVersion: SHARE,
  packImportedAt: SHARE
});

const USER = struct({
  id: SHARE,
  name: SHARE,
  title: SHARE,
  email: SHARE,
  seedSource: SHARE
});

// Quarterly CSF profile. The section rides only under include-private, so every
// declared field is a plain SHARE there.
const QUARTERLY_PROFILE = struct({
  id: SHARE,
  company: SHARE,
  createdDate: SHARE,
  lastModified: SHARE,
  quarters: list(struct({
    year: SHARE,
    quarter: SHARE,
    commentary: SHARE,
    createdDate: SHARE,
    lastModified: SHARE,
    entries: map(struct({
      subcategoryId: SHARE,
      score: SHARE,
      commentary: SHARE
    }))
  })),
  // Internal hosts and paths of another GRC tool. The whole section is already
  // left out by default; this holds even if that ever changes.
  links: list(struct({
    id: SHARE,
    subcategoryId: SHARE,
    type: SHARE,
    title: { default: EMPTY_STRING, includePrivate: SHARE },
    url: { default: EMPTY_STRING, includePrivate: SHARE },
    note: { default: EMPTY_STRING, includePrivate: SHARE }
  }))
});

// Per-record discussion comments (evaluations/controls/findings). Author
// names + free discussion text — private by the same reasoning as the user
// directory; the section rides only under the include-private opt-in.
const COMMENT = struct({
  id: SHARE,
  targetType: SHARE,
  targetId: SHARE,
  text: SHARE,
  authorId: SHARE,
  authorName: SHARE,
  mentions: SHARE,
  createdAt: SHARE
});

const CONTROL = struct({
  controlId: SHARE,
  name: SHARE,
  implementationDescription: SHARE,
  ownerId: SHARE,
  stakeholderIds: SHARE,
  linkedRequirementIds: SHARE,
  status: SHARE,
  tests: SHARE,
  frameworks: SHARE,
  artifacts: SHARE, // requirements-migration era, free text
  findings: SHARE,
  controlEvaluationBackLink: SHARE,
  externalUrl: { default: EMPTY_STRING, includePrivate: SHARE }, // #284
  // Notion page link + sync fingerprints. OMIT in both modes: it points into
  // the sender's workspace and means nothing to another install.
  notionSync: OMIT,
  assessmentId: SHARE,
  seedSource: SHARE,
  createdDate: SHARE,
  lastModified: SHARE
});

const REQUIREMENT = struct({
  id: SHARE,
  frameworkId: SHARE,
  function: SHARE,
  functionDescription: SHARE,
  category: SHARE,
  categoryDescription: SHARE,
  categoryId: SHARE,
  subcategoryId: SHARE,
  subcategoryDescription: SHARE,
  implementationExample: SHARE,
  inScope: SHARE,
  // Deprecated free-text people NAMES (pre-controls-migration). They ride
  // default shares today — the one directory-adjacent PII surface the #290
  // users-section omission does not cover. Declared SHARE to preserve
  // behavior; flagged as a named residual for a deliberate decision.
  controlOwner: SHARE,
  stakeholders: SHARE,
  implementationDescription: SHARE,
  artifacts: SHARE,
  findings: SHARE,
  controlEvaluationBackLink: SHARE
});

const FRAMEWORK = struct({
  id: SHARE,
  name: SHARE,
  shortName: SHARE,
  version: SHARE,
  source: SHARE,
  sourceUrl: SHARE, // user URL; render-gated by sanitizeExternalUrl, not export-scrubbed
  description: SHARE,
  enabled: SHARE,
  color: SHARE,
  hierarchyLabels: SHARE,
  importedDate: SHARE,
  isDefault: SHARE,
  comingSoon: SHARE // extinct v4-era flag (v<5 hard-resets); kept for old restores
});

const ARTIFACT = struct({
  id: SHARE,
  artifactId: SHARE,
  name: SHARE,
  previousNames: KEEP_ATTACHED_NAMES,
  description: SHARE,
  link: { default: EMPTY_STRING, includePrivate: SHARE }, // #284
  // Same class as findings.externalUrl: a URL the user typed pointing at their
  // own tracker. Rides shares like `link` does.
  externalUrl: { default: EMPTY_STRING, includePrivate: SHARE },
  controlId: SHARE,
  assessmentId: SHARE,
  linkedEvaluationIds: SHARE,
  complianceRequirement: SHARE,
  linkedSubcategoryIds: SHARE,
  type: SHARE,
  health: SHARE,
  createdDate: SHARE,
  lastModified: SHARE,
  jiraKey: SHARE, // named residual (PR #286 follow-up)
  status: SHARE,
  priority: SHARE, // CSV-importer-only field
  // User ids, not names — same class as findings.remediationOwner. The user
  // directory is folded separately. Panel-editable since #306; declared here
  // in the 2026-08-04 CSV parity pass, which made them importable.
  assigneeId: SHARE,
  reporterId: SHARE,
  seedSource: SHARE
});

const FINDING = struct({
  id: SHARE,
  summary: SHARE,
  name: SHARE, // 2026-08-04: panel field, sits before description
  description: SHARE,
  evaluationId: SHARE,
  controlId: SHARE,
  assessmentId: SHARE,
  complianceRequirement: SHARE,
  rootCause: SHARE,
  remediationActionPlan: SHARE,
  remediationOwner: SHARE,
  dueDate: SHARE,
  status: SHARE,
  priority: SHARE,
  createdDate: SHARE,
  lastModified: SHARE,
  jiraKey: SHARE,
  externalUrl: { default: EMPTY_STRING, includePrivate: SHARE }, // #284
  linkedArtifacts: SHARE,
  seedSource: SHARE,
  // Pack lineage + R5-class pack payload fields — filtered out with the
  // record in default mode, ride under includePrivate.
  source: SHARE,
  packSlug: SHARE,
  packVersion: SHARE,
  packRiskId: SHARE,
  packLikelihood: SHARE,
  packImpact: SHARE,
  packSubcategoryIds: SHARE
});

const METRIC = struct({
  id: SHARE,
  name: SHARE,
  type: SHARE,
  subcategoryIds: SHARE,
  description: SHARE,
  formula: SHARE,
  unit: SHARE,
  target: SHARE,
  direction: SHARE,
  frequency: SHARE,
  dataSource: SHARE,
  references: SHARE,
  notes: SHARE,
  license: SHARE, // also the hard-block key — see the metrics section filter
  source: SHARE,
  catalogSlug: SHARE,
  importedAt: SHARE
});

// System inventory record (format 6). Every field is declared SHARE at leaf
// grain, but the SECTION disposition below is { default: OMIT } — a populated
// inventory is a target list (system names + URLs + "MFA: No, secrets outside
// the vault, Confidential data"), so nothing here serializes into a default
// share under any field-level setting. The leaf declarations govern the
// include-private fold only, and force every FUTURE inventory field through
// the appearance test at commit time.
const SYSTEM = struct({
  id: SHARE,
  name: SHARE,
  description: SHARE,
  vendor: SHARE,
  deploymentType: SHARE,
  applicationUrl: SHARE, // include-private only (section-gated); render-gated by sanitizeExternalUrl
  stage: SHARE,
  vendorEolDate: SHARE,
  businessOwnerId: SHARE, // opaque refs; the directory itself is include-private-gated
  technologyOwnerId: SHARE,
  primaryContactId: SHARE,
  vendorContact: SHARE, // inline external-party PII — include-private only by section gate
  dataClassification: SHARE,
  pii: SHARE,
  regulatedDataTypes: SHARE,
  dataResidency: SHARE,
  complianceScope: SHARE,
  ssoMfa: SHARE,
  authMethod: SHARE,
  localAccounts: SHARE,
  adminCount: SHARE,
  secretsInVault: SHARE,
  provisioningMethod: SHARE,
  deprovisioningTrigger: SHARE,
  accessReviewCadence: SHARE,
  lastAccessReviewDate: SHARE,
  securityTier: SHARE,
  internetExposure: SHARE,
  siemLogging: SHARE,
  customCode: SHARE,
  segregatedEnvironments: SHARE,
  patchingResponsibility: SHARE,
  tprmDueDiligenceDate: SHARE,
  tprmArtifacts: SHARE,
  contractRenewalDate: SHARE,
  aiFeatures: SHARE,
  bcdrTier: SHARE,
  rtoHours: SHARE,
  rpoHours: SHARE,
  mtoHours: SHARE,
  backupsInPlace: SHARE,
  backupsLastTestedDate: SHARE,
  discoverySource: SHARE,
  onboardedDate: SHARE,
  retiredDate: SHARE,
  lastReviewedDate: SHARE,
  attestedById: SHARE,
  evidenceLinks: list(
    struct({
      id: SHARE,
      label: SHARE,
      url: SHARE
    })
  ),
  notes: SHARE,
  source: SHARE,
  createdDate: SHARE,
  lastModified: SHARE
});

// Record filters, per section and mode. A filter decides whether a record
// appears in the share AT ALL; field dispositions then govern its shape.
const keepAssessment = (a, ctx) => (ctx.includePrivate ? true : a.source !== 'pack');
const keepFinding = (f, ctx) =>
  ctx.includePrivate ? true : f.source !== 'pack' && !ctx.packAssessmentIds.has(f.assessmentId);
// Restricted-license metric definitions (NC/ND/proprietary — e.g. a CIS
// catalogue an org uses internally) are HARD-BLOCKED from share exports:
// redistribution is a licensing violation, so this is not overridable by the
// include-private opt-in. Imported (csv-import) metrics are additionally
// private-by-lineage in default mode.
const keepMetric = (m, ctx) =>
  ctx.includePrivate
    ? !licenseIsRestricted(m.license)
    : m.source !== 'csv-import' && !licenseIsRestricted(m.license);

/**
 * The registry proper. Section dispositions:
 *  - 'fold'  records pass filter → record transform → field fold
 *  - OMIT    key deleted from the share envelope
 * `record` names the struct spec; `filter` the record predicate;
 * `recordTransform` an optional per-record rewrite applied before the fold
 * (mode-gated inside the transform itself where needed).
 */
export const SHARE_SECTIONS = {
  users: {
    disposition: { default: OMIT, includePrivate: 'fold' },
    record: USER
  },
  controls: { disposition: 'fold', record: CONTROL },
  assessments: {
    disposition: 'fold',
    record: ASSESSMENT,
    filter: keepAssessment,
    // Order matters: the pristine swap restores the trunk first (default
    // mode only), then expansion-on-export folds addendum references into
    // the text (BOTH modes — corpus-independence is not a privacy toggle).
    observationTransform: (obs, ctx) =>
      expandObservationForShare(ctx.includePrivate ? obs : pristineObservation(obs))
  },
  requirements: { disposition: 'fold', record: REQUIREMENT },
  frameworks: { disposition: 'fold', record: FRAMEWORK },
  artifacts: { disposition: 'fold', record: ARTIFACT },
  findings: { disposition: 'fold', record: FINDING, filter: keepFinding },
  metrics: { disposition: 'fold', record: METRIC, filter: keepMetric },
  // System inventory: the users-directory pattern, hardened. OMIT by default
  // (deleted, never emptied — an emptied section would wipe the receiving
  // install's own inventory on restore); rides only under the explicit
  // include-private opt-in. metadata.systemCount is recomputed post-filter in
  // dataExport.js so the count cannot aggregate-leak the fleet size.
  systems: {
    disposition: { default: OMIT, includePrivate: 'fold' },
    record: SYSTEM
  },
  // Record comments: the users-directory pattern — OMIT by default (deleted,
  // never emptied), include-private opt-in rides them whole.
  comments: {
    disposition: { default: OMIT, includePrivate: 'fold' },
    record: COMMENT
  },
  // Quarterly CSF profiles name a company next to its lowest maturity scores
  // and free-text commentary: OMIT by default (deleted, never emptied), rides
  // only under the include-private opt-in.
  quarterlyProfiles: {
    disposition: { default: OMIT, includePrivate: 'fold' },
    record: QUARTERLY_PROFILE
  },
  // The org profile (crown jewels + tooling) is never share material —
  // unconditionally, opt-in or not.
  orgProfile: { disposition: OMIT }
};

const modeValue = (leaf, ctx) =>
  typeof leaf === 'object' && leaf !== null && !leaf.kind
    ? (ctx.includePrivate ? leaf.includePrivate : leaf.default)
    : leaf;

/**
 * Presence semantics mirror the pre-registry scrubs exactly:
 *  - SHARE emits only when the source has the key (absent stays absent);
 *  - EMPTY_STRING emits '' UNCONDITIONALLY (the historical map-spread
 *    `{ ...record, link: '' }` added the key even when the record lacked it);
 *  - EMPTY_LIST emits [] only when the key is present (#288 behavior);
 *  - REBUILD passes a falsy value through untouched (the historical
 *    `if (a.externalTracking)` guard) and rebuilds otherwise;
 *  - STRIP_IF_EXCLUDED_METRIC drops the key when it names an excluded metric;
 *  - KEEP_ATTACHED_NAMES drops the key when no former name is still in use.
 */
const foldLeaf = (value, present, disposition, out, key, ctx) => {
  switch (disposition) {
    case SHARE:
      if (present) out[key] = value;
      return;
    case OMIT:
      return;
    case EMPTY_STRING:
      out[key] = '';
      return;
    case EMPTY_LIST:
      if (present) out[key] = [];
      return;
    case REBUILD_EXTERNAL_TRACKING:
      // REBUILD the config rather than spreading it, so a legacy field
      // (v11 systemName) riding on an unmigrated record can never survive
      // into a share export. Only the non-sensitive enabled flag is kept.
      if (!present) return;
      out[key] = value
        ? {
            enabled: value.enabled === true,
            systems: { findings: '', artifacts: '', controls: '' }
          }
        : value;
      return;
    case STRIP_IF_EXCLUDED_METRIC:
      if (present && !ctx.excludedMetricIds.has(value)) out[key] = value;
      return;
    case KEEP_ATTACHED_NAMES: {
      const attached = (Array.isArray(value) ? value : []).filter((name) => ctx.attachedNames.has(name));
      if (attached.length > 0) out[key] = attached;
      return;
    }
    default:
      // Unknown disposition = programming error in the registry itself.
      throw new Error(`shareRegistry: unknown disposition "${disposition}" for "${key}"`);
  }
};

const foldNode = (value, spec, ctx) => {
  if (spec.kind === 'struct') {
    if (value === null || typeof value !== 'object') return value;
    const out = {};
    Object.entries(spec.fields).forEach(([field, fieldSpec]) => {
      const present = value[field] !== undefined;
      if (fieldSpec.kind) {
        if (present) out[field] = foldNode(value[field], fieldSpec, ctx);
      } else {
        foldLeaf(value[field], present, modeValue(fieldSpec, ctx), out, field, ctx);
      }
    });
    return out;
  }
  if (spec.kind === 'map') {
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, foldNode(v, spec.of, ctx)])
    );
  }
  if (spec.kind === 'list') {
    if (!Array.isArray(value)) return value;
    return value.map((v) => foldNode(v, spec.of, ctx));
  }
  throw new Error(`shareRegistry: unknown node kind "${spec.kind}"`);
};

/**
 * Fold one section's records through filter → record transform → field fold.
 * The observations transform is threaded explicitly because the pristine swap
 * operates at observation grain inside the assessment struct.
 */
export const foldSection = (name, records, ctx) => {
  const section = SHARE_SECTIONS[name];
  const kept = section.filter ? records.filter((r) => section.filter(r, ctx)) : records;
  return kept.map((record) => {
    let working = record;
    if (
      name === 'assessments' &&
      section.observationTransform &&
      working?.observations &&
      typeof working.observations === 'object'
    ) {
      working = {
        ...working,
        observations: Object.fromEntries(
          Object.entries(working.observations).map(([itemId, obs]) => [
            itemId,
            obs && typeof obs === 'object' ? section.observationTransform(obs, ctx) : obs
          ])
        )
      };
    }
    return foldNode(working, section.record, ctx);
  });
};

/**
 * Enumerate every declared field path (for the appearance test). Paths use
 * `[]` for list items and `{}` for map values, e.g.
 * `assessments[].observations{}.procedureSource.bankId`.
 */
export const declaredPaths = () => {
  const paths = new Set();
  const walkSpec = (spec, prefix) => {
    if (!spec.kind) {
      paths.add(prefix);
      return;
    }
    if (spec.kind === 'struct') {
      paths.add(prefix);
      Object.entries(spec.fields).forEach(([field, fieldSpec]) =>
        walkSpec(fieldSpec, prefix ? `${prefix}.${field}` : field)
      );
    } else if (spec.kind === 'map') {
      paths.add(prefix);
      walkSpec(spec.of, `${prefix}{}`);
    } else if (spec.kind === 'list') {
      paths.add(prefix);
      walkSpec(spec.of, `${prefix}[]`);
    }
  };
  Object.entries(SHARE_SECTIONS).forEach(([name, section]) => {
    paths.add(name);
    if (section.record) walkSpec(section.record, `${name}[]`);
  });
  return paths;
};

/**
 * Remove quarter-level `metricId` links that point at metric definitions the
 * share export dropped — the ID itself (e.g. a licensed catalogue's key) is a
 * linkage token that would leak the catalogue's identity through otherwise
 * shareable, user-authored assessments. Handled by STRIP_IF_EXCLUDED_METRIC
 * during the fold; ctx carries the excluded-id set.
 */
export const buildShareContext = (allMetrics, allAssessments, { includePrivate }) => {
  const excludedMetricIds = includePrivate
    ? new Set(allMetrics.filter((m) => licenseIsRestricted(m.license)).map((m) => m.id))
    : new Set(
        allMetrics
          .filter((m) => m.source === 'csv-import' || licenseIsRestricted(m.license))
          .map((m) => m.id)
      );
  const attachedNames = new Set(
    allAssessments
      .filter((a) => keepAssessment(a, { includePrivate }))
      .flatMap((a) => Object.values(a.observations || {}))
      .flatMap((obs) => obs?.linkedArtifacts || [])
  );
  return {
    includePrivate,
    excludedMetricIds,
    attachedNames,
    restrictedDroppedCount: allMetrics.filter((m) => licenseIsRestricted(m.license)).length,
    packAssessmentIds: new Set(
      allAssessments.filter((a) => a.source === 'pack').map((a) => a.id)
    )
  };
};
