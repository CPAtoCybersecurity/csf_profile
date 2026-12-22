import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';
import { sanitizeExternalUrl } from '../../utils/externalLinks';
import { LINK_TYPES, linkTypeLabel, linksFor } from '../../utils/grcLinks';
import { confirmAction } from '../ui/confirm';
import { LINK_ICONS } from './LinkCounts';
import LinkForm from './LinkForm';

const TYPE_ORDER = LINK_TYPES.map(({ id }) => id);
const inTypeOrder = (links) =>
  [...links].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));

const LinkItem = ({ link, children }) => {
  const Icon = LINK_ICONS[link.type];
  // Checked again here because browser storage can be edited by hand.
  const url = sanitizeExternalUrl(link.url);
  return (
    <li className="qp-link">
      <span className="qp-link-type"><Icon size={14} aria-hidden="true" /> {linkTypeLabel(link.type)}</span>
      <span className="qp-link-body">
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" title={url}>
            {link.title}
            <ExternalLink size={12} aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          link.title
        )}{' '}
        {url && <span className="qp-muted">{new URL(url).host}</span>}
        {link.note && <span className="qp-link-note">{link.note}</span>}
      </span>
      {children}
    </li>
  );
};

/** Links kept for the category's other subcategories, which are not lost. */
const elsewhere = (profile, category, shownIds) =>
  category.subcategories
    .filter(({ id }) => !shownIds.includes(id))
    .map(({ id }) => ({ id, count: linksFor(profile, id).length }))
    .filter(({ count }) => count > 0)
    .map(({ id, count }) => `${id} (${count})`)
    .join(', ');

const Elsewhere = ({ profile, category, shownIds }) => {
  const others = elsewhere(profile, category, shownIds);
  return others ? <p className="qp-description">Links are also kept for {others}.</p> : null;
};

/** The links of one or more subcategories, to read and open. */
export const LinkList = ({ profile, category, subcategoryIds }) => (
  <>
    {subcategoryIds.map((id) => {
      const links = inTypeOrder(linksFor(profile, id));
      return (
        <div key={id} className="qp-link-group">
          {subcategoryIds.length > 1 && <h4 className="qp-label">{id}</h4>}
          {links.length === 0 ? (
            <p className="qp-muted">No links</p>
          ) : (
            <ul className="qp-links">{links.map((link) => <LinkItem key={link.id} link={link} />)}</ul>
          )}
        </div>
      );
    })}
    <Elsewhere profile={profile} category={category} shownIds={subcategoryIds} />
  </>
);

const NEW = 'new';

/**
 * Add, edit, remove and open one subcategory's links. `startAdding` opens the
 * form straight away; `onStarted` reports that it has.
 */
const SubcategoryLinks = ({ profile, category, subcategoryId, startAdding, onStarted }) => {
  const addLinks = useQuarterlyProfileStore((state) => state.addLinks);
  const updateLink = useQuarterlyProfileStore((state) => state.updateLink);
  const removeLink = useQuarterlyProfileStore((state) => state.removeLink);
  const [editing, setEditing] = useState(null); // a link id, NEW, or null
  const [returnFocus, setReturnFocus] = useState(false);
  const addRef = useRef(null);

  useEffect(() => {
    if (!startAdding) return;
    setEditing(NEW);
    onStarted();
  }, [startAdding, onStarted]);

  useEffect(() => {
    if (!returnFocus) return;
    addRef.current?.focus();
    setReturnFocus(false);
  }, [returnFocus]);

  const links = inTypeOrder(linksFor(profile, subcategoryId));

  const close = () => {
    setEditing(null);
    setReturnFocus(true);
  };

  const handleRemove = async (link) => {
    const confirmed = await confirmAction({
      title: `Remove "${link.title}"?`,
      message: `${subcategoryId} loses this link in every quarter. The ${link.type} itself is not affected.`,
      confirmLabel: 'Remove link'
    });
    if (!confirmed) return;
    removeLink(profile.id, link.id);
    setReturnFocus(true);
  };

  const form = (link) => (
    <LinkForm
      subcategoryId={subcategoryId}
      link={link}
      links={profile.links || []}
      onCancel={close}
      onSave={(values) => {
        if (link) updateLink(profile.id, link.id, values);
        else addLinks(profile.id, [values]);
        close();
      }}
    />
  );

  return (
    <section aria-label={`${subcategoryId} links`}>
      <h3 className="qp-label">Links for {subcategoryId}, the same in every quarter</h3>
      {links.length > 0 && (
        <ul className="qp-links">
          {links.map((link) =>
            editing === link.id ? (
              <li key={link.id}>{form(link)}</li>
            ) : (
              <LinkItem key={link.id} link={link}>
                <span className="qp-link-actions">
                  <button type="button" className="btn-icon" aria-label={`Edit ${link.title}`} title="Edit" onClick={() => setEditing(link.id)}>
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-icon" aria-label={`Remove ${link.title}`} title="Remove" onClick={() => handleRemove(link)}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </span>
              </LinkItem>
            )
          )}
        </ul>
      )}
      {editing === NEW ? form(null) : (
        <button type="button" ref={addRef} className="btn-terminal qp-add-link" onClick={() => setEditing(NEW)}>
          <Plus size={14} aria-hidden="true" /> Add link
        </button>
      )}
      <Elsewhere profile={profile} category={category} shownIds={[subcategoryId]} />
    </section>
  );
};

export default SubcategoryLinks;
