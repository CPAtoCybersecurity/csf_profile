import React from 'react';
import { ClipboardCheck, FileText, ShieldCheck } from 'lucide-react';
import { countByType, describeCounts } from '../../utils/grcLinks';

export const LINK_ICONS = { control: ShieldCheck, document: FileText, test: ClipboardCheck };

/** How many links there are of each type, as an icon and a number. */
const LinkCounts = ({ links }) => {
  if (links.length === 0) return null;
  const description = describeCounts(links);
  return (
    <span className="qp-link-counts" title={description}>
      <span className="sr-only">{description}</span>
      {countByType(links).map(({ id, count }) => {
        const Icon = LINK_ICONS[id];
        return (
          <span key={id} aria-hidden="true">
            <Icon size={13} />{count}
          </span>
        );
      })}
    </span>
  );
};

export default LinkCounts;
