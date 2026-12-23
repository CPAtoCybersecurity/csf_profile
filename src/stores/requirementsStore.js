import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import Papa from 'papaparse';
import { escapeCSVValue } from '../utils/sanitize';
import useFrameworksStore from './frameworksStore';
import CSF_CORE from '../data/csfCore.json';

export const CSF_FRAMEWORK_ID = 'nist-csf-2.0';

// CSV files carry human-readable framework names (e.g. "NIST CSF 2.0") while
// stores and filters compare against framework ids (e.g. "nist-csf-2.0").
// Normalize known display names to canonical ids at ingestion so the two
// vocabularies never mix in persisted data.
const FRAMEWORK_NAME_TO_ID = {
  'nist csf 2.0': CSF_FRAMEWORK_ID,
  'nist csf': CSF_FRAMEWORK_ID,
};

export const normalizeFrameworkId = (framework) => {
  if (!framework) return framework;
  return FRAMEWORK_NAME_TO_ID[framework.toLowerCase().trim()] || framework;
};

// True when a requirement belongs to NIST CSF 2.0, accepting both the
// canonical id and legacy display-name values from older persisted data.
export const isCsfRequirement = (requirement) =>
  normalizeFrameworkId(requirement?.frameworkId) === CSF_FRAMEWORK_ID;

// Rows the user imported, as opposed to the shipped catalog. A row without a
// framework counts as catalog because that is how the catalog load reads it.
const isImportedRequirement = (requirement) =>
  Boolean(requirement?.frameworkId) && !isCsfRequirement(requirement);

// Two frameworks can use the same requirement id, so an id alone is not enough.
const requirementKey = ({ frameworkId, id }) =>
  JSON.stringify([normalizeFrameworkId(frameworkId) || CSF_FRAMEWORK_ID, id]);

// Settings lists frameworks, not requirements, so rows whose framework has no
// entry could never be deleted.
const registerFrameworksOf = (requirements) =>
  useFrameworksStore.getState().addMissingFrameworks(
    requirements.filter(isImportedRequirement).map(r => r.frameworkId)
  );

const CSF_SUBCATEGORY_IDS = CSF_CORE.flatMap(fn => fn.categories)
  .flatMap(category => category.subcategories)
  .map(subcategory => subcategory.id);

const CATALOG_ERROR = 'The CSF catalog could not be loaded. Your saved data was not changed.';

// A server can answer with an error page, an empty file or half a file, and all
// of them parse as CSV. A real catalog covers every CSF 2.0 subcategory.
const isCompleteCatalog = (catalog, parseErrors) => {
  const covered = new Set(catalog.filter(isCsfRequirement).map(r => r.subcategoryId));
  return parseErrors.length === 0
    && catalog.every(r => r.id)
    && CSF_SUBCATEGORY_IDS.every(id => covered.has(id));
};

const useRequirementsStore = create(
  persist(
    (set, get) => ({
      requirements: [],
      loading: false,
      error: null,

      // Set requirements data
      setRequirements: (requirements) => {
        set({ requirements, loading: false, error: null });
      },

      // Set loading state
      setLoading: (loading) => set({ loading }),

      // Set error state
      setError: (error) => set({ error, loading: false }),

      // Get all requirements
      getRequirements: () => get().requirements,

      // Get requirements by framework
      getRequirementsByFramework: (frameworkId) => {
        return get().requirements.filter(r => r.frameworkId === frameworkId);
      },

      // Get requirement by ID
      getRequirement: (requirementId) => {
        return get().requirements.find(r => r.id === requirementId);
      },

      // Get requirements by IDs (for control linking)
      getRequirementsByIds: (ids) => {
        return get().requirements.filter(r => ids.includes(r.id));
      },

      // Get unique functions for a framework
      getFunctions: (frameworkId = null) => {
        const reqs = frameworkId
          ? get().getRequirementsByFramework(frameworkId)
          : get().requirements;
        return [...new Set(reqs.map(r => r.function))].filter(Boolean);
      },

      // Get unique categories for a framework/function
      getCategories: (frameworkId = null, functionName = null) => {
        let reqs = get().requirements;
        if (frameworkId) reqs = reqs.filter(r => r.frameworkId === frameworkId);
        if (functionName) reqs = reqs.filter(r => r.function === functionName);
        return [...new Set(reqs.map(r => r.category))].filter(Boolean);
      },

      // Get unique subcategories
      getSubcategories: (frameworkId = null, category = null) => {
        let reqs = get().requirements;
        if (frameworkId) reqs = reqs.filter(r => r.frameworkId === frameworkId);
        if (category) reqs = reqs.filter(r => r.category === category);
        return [...new Set(reqs.map(r => r.subcategoryId))].filter(Boolean);
      },

      // Toggle requirement in scope
      toggleInScope: (requirementId) => {
        set((state) => ({
          requirements: state.requirements.map(r =>
            r.id === requirementId ? { ...r, inScope: !r.inScope } : r
          )
        }));
      },

      // Bulk set in scope
      bulkSetInScope: (requirementIds, inScope) => {
        set((state) => ({
          requirements: state.requirements.map(r =>
            requirementIds.includes(r.id) ? { ...r, inScope } : r
          )
        }));
      },

      // Clear all scope for a framework
      clearAllScope: (frameworkId = null) => {
        set((state) => ({
          requirements: state.requirements.map(r =>
            (frameworkId === null || r.frameworkId === frameworkId)
              ? { ...r, inScope: false }
              : r
          )
        }));
      },

      // Get in-scope requirements
      getInScopeRequirements: (frameworkId = null) => {
        let reqs = get().requirements.filter(r => r.inScope);
        if (frameworkId) reqs = reqs.filter(r => r.frameworkId === frameworkId);
        return reqs;
      },

      // ============ MIGRATION HELPER ============
      // Extract control-related data from requirements for migration to controlsStore.
      // This should be called during initial migration to move deprecated fields to Controls.
      getControlDataForMigration: () => {
        return get().requirements
          .filter(r =>
            r.implementationDescription ||
            r.controlOwner ||
            r.stakeholders ||
            r.artifacts ||
            r.findings
          )
          .map(r => ({
            // Use requirement ID as default control ID for CSF
            controlId: r.id,
            linkedRequirementIds: [r.id],
            frameworkId: r.frameworkId,

            // Deprecated fields to migrate
            implementationDescription: r.implementationDescription || '',
            controlOwner: r.controlOwner || '',
            stakeholders: r.stakeholders || '',
            artifacts: r.artifacts || '',
            findings: r.findings || '',
            controlEvaluationBackLink: r.controlEvaluationBackLink || ''
          }));
      },

      // Clear deprecated fields after migration (optional cleanup)
      clearDeprecatedFields: () => {
        set((state) => ({
          requirements: state.requirements.map(r => ({
            ...r,
            // Keep these as empty strings for backward compatibility, but they're deprecated
            implementationDescription: '',
            controlOwner: '',
            stakeholders: '',
            artifacts: '',
            findings: '',
            controlEvaluationBackLink: ''
          }))
        }));
        console.log('[requirementsStore] Deprecated fields cleared. Use controlsStore for control data.');
      },

      // Update a requirement (RESTRICTED - Requirements are now READ-ONLY)
      // Only inScope can be updated. Control-related data should go to controlsStore.
      // @deprecated Use controlsStore for: controlOwner, stakeholders, implementationDescription
      updateRequirement: (requirementId, updates) => {
        // Filter to only allow scope-related updates
        const allowedFields = ['inScope'];
        const filteredUpdates = {};

        for (const key of allowedFields) {
          if (updates[key] !== undefined) {
            filteredUpdates[key] = updates[key];
          }
        }

        // Warn about deprecated field updates
        const deprecatedFields = ['controlOwner', 'stakeholders', 'implementationDescription', 'artifacts', 'findings'];
        const attemptedDeprecated = Object.keys(updates).filter(k => deprecatedFields.includes(k));
        if (attemptedDeprecated.length > 0) {
          console.warn(`[requirementsStore] Attempted to update deprecated fields: ${attemptedDeprecated.join(', ')}. Use controlsStore instead.`);
        }

        if (Object.keys(filteredUpdates).length === 0) {
          return; // No valid updates
        }

        set((state) => ({
          requirements: state.requirements.map(r =>
            r.id === requirementId ? { ...r, ...filteredUpdates } : r
          )
        }));
      },

      // Delete a requirement
      deleteRequirement: (requirementId) => {
        set((state) => ({
          requirements: state.requirements.filter(r => r.id !== requirementId)
        }));
      },

      // Delete every requirement of a framework
      deleteRequirementsByFramework: (frameworkId) => {
        set((state) => ({
          requirements: state.requirements.filter(r => r.frameworkId !== frameworkId)
        }));
      },

      // Count requirements by framework
      getRequirementCount: (frameworkId) => {
        return get().requirements.filter(r => r.frameworkId === frameworkId).length;
      },

      // Import requirements from CSV for a specific framework
      importRequirementsCSV: async (csvText, frameworkId) => {
        frameworkId = normalizeFrameworkId(frameworkId);
        return new Promise((resolve, reject) => {
          Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
              const newRequirements = results.data.map((row, index) => {
                // Get framework from row or use provided frameworkId
                const rowFramework = normalizeFrameworkId(row.FRAMEWORK || row.Framework || row.framework || frameworkId);

                return {
                  id: row['Requirement ID'] || row.ID || row.id || `${rowFramework}-${index}`,
                  frameworkId: rowFramework,
                  function: row['CSF FUNCTION'] || row['CSF Function'] || row.Function || row.function || row.level1 || '',
                  category: row['Category Name'] || row.CATEGORY || row.Category || row.category || row.level2 || '',
                  subcategoryId: row['SUBCATEGORY ID'] || row['Subcategory ID'] || row.subcategoryId || row.Subcategory || row.level3 || '',
                  subcategoryDescription: row['SUBCATEGORY DESCRIPTION'] || row['Subcategory Description'] || row.subcategoryDescription || '',
                  implementationExample: row['IMPLEMENTATION EXAMPLE'] || row['Implementation Example'] || row.implementationExample || row.level4 || '',
                  inScope: (row['In Scope'] || row['In Scope?'] || 'No').toLowerCase() === 'yes',
                  // Additional metadata
                  functionDescription: row['CSF Function Description'] || row['Function Description'] || row.functionDescription || '',
                  categoryDescription: row['Category Description'] || row.categoryDescription || '',
                  // Confluence fields
                  controlOwner: row['Control Owner'] || row.controlOwner || '',
                  stakeholders: row['Stakeholders'] || row.stakeholders || ''
                };
              });

              // Replace this framework. The file can also hold rows for other
              // frameworks, so replace those row by row instead of duplicating them.
              const incoming = new Set(newRequirements.map(requirementKey));
              set((state) => ({
                requirements: [
                  ...state.requirements.filter(r =>
                    r.frameworkId !== frameworkId && !incoming.has(requirementKey(r))
                  ),
                  ...newRequirements
                ]
              }));
              registerFrameworksOf(newRequirements);

              resolve(newRequirements.length);
            },
            error: (error) => {
              console.error('Requirements CSV parse error:', error);
              reject(new Error('Failed to import CSV file. Please verify the file format.'));
            }
          });
        });
      },

      // Load initial CSF data from Confluence-Requirements.csv
      // NOTE: Requirements are READ-ONLY framework data. The CSV may contain control-related
      // fields (controlOwner, implementationDescription, etc.) for migration purposes,
      // but these should be migrated to controlsStore and are deprecated here.
      loadInitialData: async () => {
        try {
          set({ loading: true, error: null });

          const response = await fetch('/Confluence-Requirements.csv');
          if (!response.ok) throw new Error(`Catalog request failed with status ${response.status}`);
          const csvText = await response.text();

          return new Promise((resolve, reject) => {
            Papa.parse(csvText, {
              header: true,
              skipEmptyLines: true,
              complete: (results) => {
                // This runs on every page load and refreshes only the rows in the file:
                // carry over their scope, and keep the frameworks the user imported.
                const savedScope = new Map(get().requirements.map(r => [requirementKey(r), r.inScope]));
                const catalog = results.data.map(row => {
                  // Extract category ID from category string if present
                  const categoryIdMatch = row['Category Name'] && row['Category Name'].match(/\(([^)]+)\)/);
                  const categoryId = categoryIdMatch ? categoryIdMatch[1] : '';

                  const id = row['Requirement ID'] || row.ID || '';
                  const frameworkId = normalizeFrameworkId(row.Framework || row.FRAMEWORK) || CSF_FRAMEWORK_ID;

                  return {
                    // === FRAMEWORK DATA (Read-Only) ===
                    id,
                    frameworkId,
                    function: row['CSF Function'] || row['CSF FUNCTION'] || row.Function || '',
                    functionDescription: row['CSF Function Description'] || row['Function Description'] || '',
                    category: row['Category Name'] || row.CATEGORY || row.Category || '',
                    categoryDescription: row['Category Description'] || '',
                    categoryId: categoryId,
                    subcategoryId: row['Subcategory ID'] || row['SUBCATEGORY ID'] || '',
                    subcategoryDescription: row['Subcategory Description'] || row['SUBCATEGORY DESCRIPTION'] || '',
                    implementationExample: row['Implementation Example'] || row['IMPLEMENTATION EXAMPLE'] || '',

                    // === SCOPE (User-Manageable) ===
                    inScope: savedScope.get(requirementKey({ frameworkId, id })) ?? true, // Pre-loaded requirements start in scope

                    // === DEPRECATED FIELDS (Migrate to controlsStore) ===
                    // These are loaded for backward compatibility but should NOT be edited here.
                    // Use getControlDataForMigration() to extract and migrate to controlsStore.
                    implementationDescription: row['Implementation Description (Control)'] || '',
                    controlOwner: row['Control Owner'] || '',
                    stakeholders: row['Stakeholders'] || '',
                    artifacts: row['Artifacts'] || '',
                    findings: row['Findings'] || '',
                    controlEvaluationBackLink: row['Control Evaluation Back Link'] || ''
                  };
                });

                if (!isCompleteCatalog(catalog, results.errors)) {
                  console.error('CSF catalog is incomplete or not a catalog; keeping saved requirements');
                  set({ error: CATALOG_ERROR, loading: false });
                  reject(new Error(CATALOG_ERROR));
                  return;
                }

                // A self-hosted catalog can list other frameworks too. Those rows were just
                // loaded from the file, so don't keep their saved copies as well.
                const inCatalog = new Set(catalog.map(requirementKey));
                const imported = get().requirements.filter(r =>
                  isImportedRequirement(r) && !inCatalog.has(requirementKey(r))
                );
                const requirements = [...catalog, ...imported];
                set({ requirements, loading: false, error: null });
                registerFrameworksOf(imported);
                resolve(requirements);
              },
              error: (error) => {
                console.error('CSV parse error:', error);
                set({ error: CATALOG_ERROR, loading: false });
                reject(error);
              }
            });
          });
        } catch (err) {
          console.error('CSV load error:', err);
          set({ error: CATALOG_ERROR, loading: false });
          throw err;
        }
      },

      // Export requirements to CSV
      exportRequirementsCSV: (frameworkId = null) => {
        let reqs = get().requirements;
        if (frameworkId) {
          reqs = reqs.filter(r => r.frameworkId === frameworkId);
        }

        const csvData = reqs.map(r => ({
          'Requirement ID': escapeCSVValue(r.id),
          'Framework': escapeCSVValue(r.frameworkId),
          'CSF Function': escapeCSVValue(r.function),
          'Category Name': escapeCSVValue(r.category),
          'Subcategory ID': escapeCSVValue(r.subcategoryId),
          'Subcategory Description': escapeCSVValue(r.subcategoryDescription || ''),
          'Implementation Example': escapeCSVValue(r.implementationExample),
          'Control Owner': escapeCSVValue(r.controlOwner || ''),
          'Stakeholders': escapeCSVValue(r.stakeholders || ''),
          'In Scope': r.inScope ? 'Yes' : 'No'
        }));

        const csv = Papa.unparse(csvData);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        const date = new Date().toISOString().split('T')[0];
        const frameworkSuffix = frameworkId ? `_${frameworkId}` : '';

        link.setAttribute('href', url);
        link.setAttribute('download', `requirements${frameworkSuffix}_${date}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      },

      // Export requirements to Confluence Database format
      // Matches the Confluence Requirements database schema
      exportForConfluenceCSV: (frameworkId = null, controlsStore = null, userStore = null) => {
        let reqs = get().requirements;
        if (frameworkId) {
          reqs = reqs.filter(r => r.frameworkId === frameworkId);
        }

        const users = userStore?.getState?.()?.users || [];
        const getUserName = (userId) => {
          const user = users.find(u => u.id === userId);
          return user?.name || '';
        };

        // Get controls to find owner and stakeholders for each requirement
        const controls = controlsStore?.getState?.()?.controls || [];
        const getControlsForRequirement = (reqId) => {
          return controls.filter(c =>
            (c.linkedRequirementIds || []).includes(reqId)
          );
        };

        const csvData = reqs.map(r => {
          const linkedControls = getControlsForRequirement(r.id);
          const controlOwners = [...new Set(linkedControls.map(c => getUserName(c.ownerId)).filter(Boolean))];
          const controlStakeholders = [...new Set(
            linkedControls.flatMap(c => (c.stakeholderIds || []).map(id => getUserName(id)))
          )].filter(Boolean);
          const controlsInScope = linkedControls.map(c => c.controlId).join(', ');

          // Get implementation descriptions from linked controls
          const implementationDescriptions = linkedControls
            .map(c => c.implementationDescription)
            .filter(Boolean)
            .join(' | ');

          return {
            'Requirement ID': escapeCSVValue(r.id),
            'Framework': escapeCSVValue(r.frameworkId || 'NIST CSF 2.0'),
            'CSF Function': escapeCSVValue(r.function),
            'CSF Function Description': escapeCSVValue(r.functionDescription || ''),
            'Category Name': escapeCSVValue(r.category),
            'Category Description': escapeCSVValue(r.categoryDescription || ''),
            'Subcategory ID': escapeCSVValue(r.subcategoryId),
            'Subcategory Description': escapeCSVValue(r.subcategoryDescription),
            'Implementation Example': escapeCSVValue(r.implementationExample),
            'Implementation Description (Control)': escapeCSVValue(implementationDescriptions),
            'In Scope': r.inScope ? 'Yes' : 'No',
            'Control Owner': escapeCSVValue(controlOwners.join(', ')),
            'Stakeholders': escapeCSVValue(controlStakeholders.join(', ')),
            'Controls In Scope': escapeCSVValue(controlsInScope)
          };
        });

        const csv = Papa.unparse(csvData);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        const date = new Date().toISOString().split('T')[0];
        const frameworkSuffix = frameworkId ? `_${frameworkId}` : '';

        link.setAttribute('href', url);
        link.setAttribute('download', `confluence_requirements${frameworkSuffix}_${date}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    }),
    {
      name: 'csf-requirements-storage',
      partialize: (state) => ({
        requirements: state.requirements
      })
    }
  )
);

export default useRequirementsStore;
