import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';
import { quotaSafeLocalStorage } from '../utils/safeStorage';
import useAuditLogStore from './auditLogStore';
import {
  comparePeriods,
  createEntries,
  createEntry,
  findQuarter,
  isSubcategoryOf,
  isValidPeriod,
  isValidScore,
  periodKey,
  periodLabel,
  selectionSource
} from '../utils/quarterlyProfile';

/**
 * Quarterly CSF profiles — one record per company, holding its quarters.
 *
 *   { id, company, createdDate, lastModified,
 *     quarters: [{ year, quarter, commentary, createdDate, lastModified,
 *                  entries: { 'GV.OC': { subcategoryId, score, commentary } } }] }
 *
 * This is a separate store because an assessment in assessmentsStore is a
 * different thing: it scores many implementation examples for one calendar
 * year, in quarter-point steps, with 0 as the default score. It cannot hold one
 * subcategory per category, a selection that varies by quarter, or "not scored".
 *
 * Entries are objects keyed by category id, which makes "exactly one selection
 * per category" structural and leaves room for further per-subcategory fields.
 * The stable profile `id` survives a company rename, so other records can point
 * at `id` + subcategory id.
 *
 * Seeds EMPTY by design. PRIVACY: a profile names a company next to its weakest
 * controls, so share exports omit the section by default (shareRegistry.js).
 */

const logTarget = (profileId, key) => ({
  targetType: 'quarterly-profile',
  targetId: `${profileId}::${key}`
});

const entityName = (profile, quarter) => `${profile.company} ${periodLabel(quarter)}`;

const createQuarter = ({ year, quarter }, quarters) => {
  const now = new Date().toISOString();
  return {
    year,
    quarter,
    commentary: '',
    entries: createEntries(selectionSource(quarters, { year, quarter })),
    createdDate: now,
    lastModified: now
  };
};

const sameCompany = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

const useQuarterlyProfileStore = create(
  persist(
    (set, get) => {
      const getProfile = (id) => get().quarterlyProfiles.find((p) => p.id === id) || null;

      const isNameTaken = (company, exceptId = null) =>
        get().quarterlyProfiles.some((p) => p.id !== exceptId && sameCompany(p.company, company));

      const patchProfile = (id, updater) =>
        set((state) => ({
          quarterlyProfiles: state.quarterlyProfiles.map((p) =>
            p.id === id ? { ...updater(p), lastModified: new Date().toISOString() } : p
          )
        }));

      const patchQuarter = (id, key, patch) =>
        patchProfile(id, (p) => ({
          ...p,
          quarters: p.quarters.map((q) =>
            periodKey(q) === key ? { ...q, ...patch, lastModified: new Date().toISOString() } : q
          )
        }));

      const logQuarter = (action, profile, quarter) =>
        useAuditLogStore.getState().addEntry({
          action,
          entity: entityName(profile, quarter),
          ...logTarget(profile.id, periodKey(quarter))
        });

      return {
        quarterlyProfiles: [],

        /** Full replace — restore (dataImport.js) uses this, already normalized. */
        setQuarterlyProfiles: (profiles) =>
          set({ quarterlyProfiles: Array.isArray(profiles) ? profiles : [] }),

        /**
         * Start tracking a company with its first quarter. Returns the profile,
         * or null when the name is blank or taken, or the period is invalid.
         */
        createProfile: ({ company, year, quarter }) => {
          const name = typeof company === 'string' ? company.trim() : '';
          if (!name || isNameTaken(name) || !isValidPeriod({ year, quarter })) return null;
          const first = createQuarter({ year, quarter }, []);
          const profile = {
            id: uuidv4(),
            company: name,
            quarters: [first],
            createdDate: first.createdDate,
            lastModified: first.lastModified
          };
          set((state) => ({ quarterlyProfiles: [...state.quarterlyProfiles, profile] }));
          logQuarter('assessment_created', profile, first);
          return profile;
        },

        /** Rename a company. Returns false when the name is blank or taken. */
        renameCompany: (id, company) => {
          const name = typeof company === 'string' ? company.trim() : '';
          const profile = getProfile(id);
          if (!profile || !name || isNameTaken(name, id)) return false;
          patchProfile(id, (p) => ({ ...p, company: name }));
          useAuditLogStore.getState().logFieldChanges({
            targetType: 'quarterly-profile',
            targetId: id,
            entity: name,
            before: profile,
            after: { company: name },
            fields: ['company'],
            defaultAction: 'assessment_updated'
          });
          return true;
        },

        deleteProfile: (id) => {
          const profile = getProfile(id);
          if (!profile) return;
          set((state) => ({
            quarterlyProfiles: state.quarterlyProfiles.filter((p) => p.id !== id)
          }));
          useAuditLogStore.getState().addEntry({
            action: 'assessment_deleted',
            entity: `${profile.company} (all quarters)`,
            targetType: 'quarterly-profile',
            targetId: id
          });
        },

        /**
         * Add a quarter, carrying the subcategory selection forward. Returns the
         * quarter, or null when the period is invalid or already recorded.
         */
        addQuarter: (id, { year, quarter }) => {
          const profile = getProfile(id);
          if (!profile || !isValidPeriod({ year, quarter })) return null;
          if (findQuarter(profile, periodKey({ year, quarter }))) return null;
          const created = createQuarter({ year, quarter }, profile.quarters);
          patchProfile(id, (p) => ({
            ...p,
            quarters: [...p.quarters, created].sort(comparePeriods)
          }));
          logQuarter('assessment_created', profile, created);
          return created;
        },

        /** Delete one quarter. A profile always keeps at least one. */
        deleteQuarter: (id, key) => {
          const profile = getProfile(id);
          const quarter = findQuarter(profile, key);
          if (!quarter || profile.quarters.length === 1) return;
          patchProfile(id, (p) => ({
            ...p,
            quarters: p.quarters.filter((q) => periodKey(q) !== key)
          }));
          logQuarter('assessment_deleted', profile, quarter);
        },

        /**
         * Update one category's `subcategoryId`, `score` or `commentary`.
         * Choosing a different subcategory clears the score and commentary,
         * which described the previous one. Invalid values are ignored.
         */
        updateEntry: (id, key, categoryId, updates) => {
          const profile = getProfile(id);
          const quarter = findQuarter(profile, key);
          const before = quarter?.entries[categoryId];
          if (!before) return;

          let after = before;
          if (
            updates.subcategoryId !== undefined &&
            updates.subcategoryId !== before.subcategoryId &&
            isSubcategoryOf(updates.subcategoryId, categoryId)
          ) {
            after = createEntry(updates.subcategoryId);
          }
          if (updates.score === null || isValidScore(updates.score)) {
            after = { ...after, score: updates.score };
          }
          if (typeof updates.commentary === 'string') {
            after = { ...after, commentary: updates.commentary };
          }
          if (after === before) return;

          patchQuarter(id, key, { entries: { ...quarter.entries, [categoryId]: after } });
          // Score and commentary are labelled with the subcategory they were
          // recorded against, so the log never reads as one continuous score
          // across a selection change.
          useAuditLogStore.getState().logFieldChanges({
            ...logTarget(id, key),
            entity: entityName(profile, quarter),
            before,
            after,
            fields: [
              { key: 'score', label: `${before.subcategoryId} score`, action: 'score_changed' },
              { key: 'commentary', label: `${before.subcategoryId} commentary` },
              { key: 'subcategoryId', label: `${categoryId} selected subcategory` }
            ],
            defaultAction: 'assessment_updated'
          });
        },

        setQuarterCommentary: (id, key, commentary) => {
          const profile = getProfile(id);
          const quarter = findQuarter(profile, key);
          if (!quarter || typeof commentary !== 'string') return;
          patchQuarter(id, key, { commentary });
          useAuditLogStore.getState().logFieldChanges({
            ...logTarget(id, key),
            entity: entityName(profile, quarter),
            before: quarter,
            after: { commentary },
            fields: [{ key: 'commentary', label: 'Quarter commentary' }],
            defaultAction: 'assessment_updated'
          });
        }
      };
    },
    {
      name: 'csf-quarterly-profiles-storage',
      version: 1,
      storage: createJSONStorage(() => quotaSafeLocalStorage),
      partialize: (state) => ({ quarterlyProfiles: state.quarterlyProfiles })
    }
  )
);

export default useQuarterlyProfileStore;
