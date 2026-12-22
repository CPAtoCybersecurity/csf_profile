import React from 'react';
import { ChevronRight, MessageSquareText } from 'lucide-react';
import LinkCounts from './LinkCounts';

/**
 * A category's row header, which opens the detail row below it. On a phone it
 * also carries what the hidden columns would show.
 */
const CategoryToggle = ({ category, isOpen, detailId, hasCommentary, links, onToggle }) => (
  <button
    type="button"
    className="qp-toggle"
    aria-expanded={isOpen}
    aria-controls={isOpen ? detailId : undefined}
    onClick={onToggle}
  >
    <ChevronRight size={14} className="qp-chevron" aria-hidden="true" />
    <span className="qp-id">{category.id}</span>{' '}
    <span className="qp-name">{category.name}</span>
    <span className="qp-row-marks">
      {hasCommentary && <MessageSquareText size={13} aria-hidden="true" />}
      <LinkCounts links={links} />
    </span>
  </button>
);

/** Which rows are open. `allIds` are the rows on screen, for expand all. */
export const useOpenRows = (allIds, initial = []) => {
  const [open, setOpen] = React.useState(() => new Set(initial));
  const allOpen = allIds.length > 0 && allIds.every((id) => open.has(id));
  return {
    isOpen: (id) => open.has(id),
    openRow: (id) => setOpen((current) => new Set(current).add(id)),
    toggle: (id) =>
      setOpen((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    allOpen,
    toggleAll: () => setOpen(new Set(allOpen ? [] : allIds))
  };
};

export default CategoryToggle;
