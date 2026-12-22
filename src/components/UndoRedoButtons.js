import React from 'react';
import { Undo2, Redo2 } from 'lucide-react';
import useCSFStore from '../stores/csfStore';

/** Shown only while there is something to undo or redo. */
export function UndoRedoButtons() {
  // Select values individually to avoid creating new object references
  const undo = useCSFStore((state) => state.undo);
  const redo = useCSFStore((state) => state.redo);
  const historyIndex = useCSFStore((state) => state.historyIndex);
  const historyLength = useCSFStore((state) => state.history.length);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < historyLength - 1;
  if (!canUndo && !canRedo) return null;

  return (
    <>
      <button type="button" onClick={undo} disabled={!canUndo} className="btn-icon" title="Undo (Ctrl+Z)" aria-label="Undo">
        <Undo2 size={17} aria-hidden="true" />
      </button>
      <button type="button" onClick={redo} disabled={!canRedo} className="btn-icon" title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
        <Redo2 size={17} aria-hidden="true" />
      </button>
    </>
  );
}

export default UndoRedoButtons;
