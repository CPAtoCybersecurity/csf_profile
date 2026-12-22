const hasEvidence = (assessment) => (id) => assessment?.observations?.[id]?.linkedArtifacts?.length > 0;

/**
 * How many in-scope items have an artifact attached to their evaluation.
 * An artifact's own Control ID is not counted: it names a single item, while
 * one artifact can be attached to many. `percent` is not rounded.
 */
export const evidenceCoverage = (assessment, ids = assessment?.scopeIds || []) => {
  const withEvidence = ids.filter(hasEvidence(assessment)).length;
  return { withEvidence, total: ids.length, percent: ids.length > 0 ? (withEvidence / ids.length) * 100 : 0 };
};
