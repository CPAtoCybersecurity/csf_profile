import CSF_CORE from '../data/csfCore.json';

const HEADER = 'Requirement ID,Framework,Subcategory ID,Implementation Example';
const SUBCATEGORY_IDS = CSF_CORE.flatMap((fn) => fn.categories)
  .flatMap((category) => category.subcategories)
  .map((subcategory) => subcategory.id);

/**
 * A complete CSF catalog file. `examples` maps a requirement id to its text;
 * every subcategory they don't cover gets one filler row, so the file passes
 * the completeness check. A filler row's id is its subcategory id.
 */
export const catalogCsv = (examples) => {
  const rows = Object.entries(examples).map(([id, text]) => [id, id.split(' ')[0], text]);
  const covered = new Set(rows.map(([, subcategoryId]) => subcategoryId));
  const filler = SUBCATEGORY_IDS.filter((id) => !covered.has(id)).map((id) => [id, id, 'Filler']);
  return [HEADER, ...[...rows, ...filler].map(([id, sub, text]) => `${id},NIST CSF 2.0,${sub},${text}`)].join('\n');
};

export const isFiller = (requirement) => requirement.id === requirement.subcategoryId;
