import React from 'react';
import { create } from 'zustand';
import Dialog from './Dialog';

const useConfirmStore = create(() => ({ request: null }));

const settle = (answer) => {
  const { request } = useConfirmStore.getState();
  if (!request) return;
  useConfirmStore.setState({ request: null });
  request.resolve(answer);
};

/**
 * Ask before an action that loses work. Resolves true only when the person
 * confirms; closing the dialog any other way resolves false.
 *
 *   if (!(await confirmAction({ title, message, confirmLabel }))) return;
 */
export const confirmAction = ({ title, message, confirmLabel = 'Delete', danger = true }) => {
  settle(false);
  return new Promise((resolve) => {
    useConfirmStore.setState({ request: { title, message, confirmLabel, danger, resolve } });
  });
};

/** Renders the pending confirmation. Mounted once, at the app root. */
export const ConfirmHost = () => {
  const request = useConfirmStore((state) => state.request);
  if (!request) return null;
  const cancel = () => settle(false);

  return (
    <Dialog title={request.title} description={request.message} onClose={cancel} size="sm">
      <div className="dialog-footer">
        <button type="button" className="btn-terminal" onClick={cancel} data-autofocus>Cancel</button>
        <button
          type="button"
          className={`btn-terminal ${request.danger ? 'btn-danger' : 'btn-terminal-primary'}`}
          onClick={() => settle(true)}
        >
          {request.confirmLabel}
        </button>
      </div>
    </Dialog>
  );
};
