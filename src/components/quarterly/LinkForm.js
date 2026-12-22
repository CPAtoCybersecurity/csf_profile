import React, { useEffect, useId, useRef, useState } from 'react';
import { LINK_TYPES, checkLink, findDuplicate } from '../../utils/grcLinks';

const Field = ({ id, label, error, className, children }) => (
  <div className={className}>
    <label className="qp-label" htmlFor={id}>{label}</label>
    {children}
    {error && <p id={`${id}-error`} className="qp-error" role="alert">{error}</p>}
  </div>
);

/** Add or edit one link. `onSave` gets a checked link. */
const LinkForm = ({ subcategoryId, link, links, onSave, onCancel }) => {
  const id = useId();
  const formRef = useRef(null);
  const [values, setValues] = useState({ type: 'control', title: '', url: '', note: '', ...link });
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    formRef.current.elements.type.focus();
  }, []);

  const fieldProps = (field) => ({
    id: `${id}-${field}`,
    name: field,
    className: 'qp-input',
    value: values[field],
    'aria-invalid': problem?.field === field || undefined,
    'aria-describedby': problem?.field === field ? `${id}-${field}-error` : undefined,
    onChange: (e) => {
      setValues({ ...values, [field]: e.target.value });
      if (problem?.field === field) setProblem(null);
    }
  });
  const errorFor = (field) => (problem?.field === field ? problem.error : null);

  const handleSubmit = (e) => {
    e.preventDefault();
    const checked = checkLink({ ...values, subcategoryId });
    const result =
      checked.link && findDuplicate(links, checked.link, link?.id)
        ? { field: 'url', error: `${subcategoryId} already has this ${checked.link.type} link` }
        : checked;
    if (result.link) {
      onSave(result.link);
      return;
    }
    setProblem(result);
    formRef.current.elements[result.field].focus();
  };

  const handleKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    onCancel();
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <form
      ref={formRef}
      className="qp-link-form"
      aria-label={link ? `Edit ${link.title}` : `Add ${subcategoryId} link`}
      noValidate
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <Field id={`${id}-type`} label="Type" error={errorFor('type')}>
        <select {...fieldProps('type')}>
          {LINK_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
        </select>
      </Field>
      <Field id={`${id}-title`} label="Title" error={errorFor('title')}>
        <input {...fieldProps('title')} autoComplete="off" placeholder="AC-2 Account management" />
      </Field>
      <Field id={`${id}-url`} label="URL" error={errorFor('url')} className="qp-link-form-wide">
        <input {...fieldProps('url')} type="url" autoComplete="off" placeholder="https://" />
      </Field>
      <Field id={`${id}-note`} label="Note (optional)" error={errorFor('note')} className="qp-link-form-wide">
        <input {...fieldProps('note')} autoComplete="off" />
      </Field>
      <div className="qp-link-form-actions">
        <button type="submit" className="btn-terminal btn-terminal-primary">{link ? 'Save link' : 'Add link'}</button>
        <button type="button" className="btn-terminal" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
};

export default LinkForm;
