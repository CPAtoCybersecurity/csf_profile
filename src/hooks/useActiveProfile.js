import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import useQuarterlyProfileStore from '../stores/quarterlyProfileStore';
import useUIStore from '../stores/uiStore';

const mostRecent = (profiles) =>
  profiles.reduce((best, p) => (!best || p.lastModified > best.lastModified ? p : best), null);

/**
 * The company the quarterly views are showing: the one in the URL, else the one
 * opened last, else the one edited last. Opening a link to a company remembers it.
 */
export const useActiveProfile = () => {
  const profiles = useQuarterlyProfileStore((state) => state.quarterlyProfiles);
  const activeId = useUIStore((state) => state.activeProfileId);
  const setActiveProfileId = useUIStore((state) => state.setActiveProfileId);
  const [params] = useSearchParams();

  const find = (id) => profiles.find((p) => p.id === id);
  const requested = find(params.get('company'));
  const requestedId = requested?.id;

  useEffect(() => {
    if (requestedId) setActiveProfileId(requestedId);
  }, [requestedId, setActiveProfileId]);

  return { profiles, profile: requested || find(activeId) || mostRecent(profiles) };
};

export default useActiveProfile;
