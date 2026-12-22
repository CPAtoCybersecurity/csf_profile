import React, { useId, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Upload } from 'lucide-react';
import useQuarterlyProfileStore from '../../stores/quarterlyProfileStore';
import { ROW_STATUS, linkTypeLabel, parseLinks } from '../../utils/grcLinks';
import Dialog from '../ui/Dialog';
import FilterGroup from '../ui/FilterGroup';

const MAX_FILE_BYTES = 1024 * 1024;
const ALL = 'all';
const EXAMPLE = [
  'Subcategory ID,Type,Title,URL,Note',
  'PR.AA-05,Control,AC-6 Least privilege,https://grc.example.com/controls/AC-6,',
  'PR.AA-05,Test,Quarterly access review,https://grc.example.com/tests/118,Due in March'
].join('\n');

const RESULT_LABELS = {
  [ROW_STATUS.READY]: 'Ready',
  [ROW_STATUS.DUPLICATE]: 'Duplicate',
  [ROW_STATUS.REJECTED]: 'Rejected'
};

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const RowsTable = ({ caption, rows, assessedIds }) => (
  <div className="qp-import-table" role="region" aria-label={caption} tabIndex={0}>
    <table className="table-professional">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Row</th>
          <th scope="col">Result</th>
          <th scope="col">Subcategory</th>
          <th scope="col">Type</th>
          <th scope="col">Title</th>
          <th scope="col">URL</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ row, status, reason, values, link }) => (
          <tr key={row}>
            <td className="qp-num">{row}</td>
            <td>
              <span className={`qp-result is-${status}`}>{RESULT_LABELS[status]}</span>
              {reason && <span className="qp-result-reason">{reason}</span>}
              {link && !assessedIds.has(link.subcategoryId) && (
                <span className="qp-result-reason">Not assessed this quarter</span>
              )}
            </td>
            <td>{link?.subcategoryId || values.subcategoryId}</td>
            <td>{link ? linkTypeLabel(link.type) : values.type}</td>
            <td className="qp-import-text" title={values.title}>{values.title}</td>
            <td className="qp-import-text" title={values.url}>{values.url}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** Add many links at once, from pasted rows or a CSV file, after a preview. */
const ImportLinksDialog = ({ profile, quarter, onClose }) => {
  const id = useId();
  const addLinks = useQuarterlyProfileStore((state) => state.addLinks);
  const fileRef = useRef(null);
  const [text, setText] = useState('');
  const [fileError, setFileError] = useState(null);
  const [filter, setFilter] = useState(ALL);
  const [report, setReport] = useState(null); // { added, rows } once the links are in

  const { error, rows } = useMemo(() => parseLinks(text, profile.links), [text, profile.links]);
  const assessedIds = new Set(Object.values(quarter.entries).map((entry) => entry.subcategoryId));
  const withStatus = (status) => rows.filter((row) => row.status === status);
  const ready = withStatus(ROW_STATUS.READY);
  const duplicates = withStatus(ROW_STATUS.DUPLICATE);
  const rejected = withStatus(ROW_STATUS.REJECTED);
  const problem = fileError || error;

  const changeText = (next) => {
    setText(next);
    setFileError(null);
    setFilter(ALL);
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      changeText('');
      setFileError('That file is larger than 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => changeText(String(reader.result));
    reader.onerror = () => setFileError('That file could not be read.');
    reader.readAsText(file);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const left = rows.filter(({ status }) => status !== ROW_STATUS.READY);
    const added = addLinks(profile.id, ready.map(({ link }) => link)).length;
    if (left.length === 0) {
      toast.success(`${plural(added, 'link')} added`);
      onClose();
      return;
    }
    setReport({ added, rows: left });
  };

  if (report) {
    return (
      <Dialog key="report" title={`${plural(report.added, 'link')} added`} size="xl" onClose={onClose}>
        <div className="dialog-body">
          <p role="status">
            {plural(report.rows.length, 'row')} {report.rows.length === 1 ? 'was' : 'were'} not added.
          </p>
          <RowsTable caption="Rows not added" rows={report.rows} assessedIds={assessedIds} />
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn-terminal btn-terminal-primary" data-autofocus onClick={onClose}>Done</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      key="import"
      title="Import links"
      description={`Add links to ${profile.company} from a spreadsheet or another tool's export.`}
      size="xl"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="dialog-body">
          <div>
            <div className="qp-import-source">
              <label className="qp-label" htmlFor={`${id}-text`}>Paste rows, or choose a CSV file</label>
              <button type="button" className="btn-terminal" onClick={() => fileRef.current.click()}>
                <Upload size={14} aria-hidden="true" /> Choose CSV file
              </button>
              <input ref={fileRef} type="file" accept=".csv,text/csv" hidden aria-label="CSV file" onChange={handleFile} />
            </div>
            <textarea
              id={`${id}-text`}
              className="qp-input qp-import-input"
              rows={rows.length > 0 ? 4 : 7}
              data-autofocus
              spellCheck={false}
              placeholder={EXAMPLE}
              aria-describedby={`${id}-help`}
              value={text}
              onChange={(e) => changeText(e.target.value)}
            />
            <p id={`${id}-help`} className="qp-description">
              Columns: subcategory ID, type (Control, Document or Test), title, URL, and an optional note.
              Use that order, or include a header row. URLs must start with https:// or http://.
            </p>
          </div>
          {problem && <p className="callout callout-danger" role="alert">{problem}</p>}
          {rows.length > 0 && (
            <>
              <FilterGroup
                label="Show rows"
                value={filter}
                onChange={setFilter}
                options={[
                  { id: ALL, label: 'All rows', count: rows.length },
                  { id: ROW_STATUS.READY, label: 'Ready', count: ready.length },
                  { id: ROW_STATUS.DUPLICATE, label: 'Duplicates', count: duplicates.length },
                  { id: ROW_STATUS.REJECTED, label: 'Rejected', count: rejected.length }
                ]}
              />
              <RowsTable caption="Preview" rows={filter === ALL ? rows : withStatus(filter)} assessedIds={assessedIds} />
            </>
          )}
          <p className="sr-only" role="status">
            {rows.length > 0 && `${ready.length} ready, ${plural(duplicates.length, 'duplicate')}, ${rejected.length} rejected`}
          </p>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn-terminal" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-terminal btn-terminal-primary" disabled={ready.length === 0}>
            {ready.length === 0 ? 'Add links' : `Add ${plural(ready.length, 'link')}`}
          </button>
        </div>
      </form>
    </Dialog>
  );
};

export default ImportLinksDialog;
