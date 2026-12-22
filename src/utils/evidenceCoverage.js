const trimmed = (name) => String(name ?? '').trim();

/** Every name that evaluations may use for these artifacts. */
const knownNames = (artifacts) => new Set(
  (artifacts || [])
    .flatMap((artifact) => [artifact?.name, ...[].concat(artifact?.previousNames || [])])
    .map(trimmed)
    .filter(Boolean)
);

/**
 * How many in-scope items have an artifact attached to their evaluation.
 *
 * Evaluations store artifact names, and keep them after an artifact is renamed
 * or deleted. A former name counts; the name of a deleted artifact does not.
 * Pass every artifact, not one assessment's: an attachment can point at any.
 *
 * An artifact's own Control ID is not counted: it names a single item, while
 * one artifact can be attached to many. `percent` is not rounded.
 */
export const evidenceCoverage = (assessment, artifacts, ids = assessment?.scopeIds || []) => {
  const names = knownNames(artifacts);
  const withEvidence = ids.filter((id) => (
    [].concat(assessment?.observations?.[id]?.linkedArtifacts || []).some((name) => names.has(trimmed(name)))
  )).length;
  return { withEvidence, total: ids.length, percent: ids.length > 0 ? (withEvidence / ids.length) * 100 : 0 };
};
