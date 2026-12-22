import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import Dialog from './ui/Dialog';

/**
 * ExportPasswordDialog
 *
 * Collects an optional password for export encryption.
 * - If the password is empty, the export should proceed unencrypted.
 * - If the password is set, the caller should encrypt before downloading.
 */
const ExportPasswordDialog = ({
  isOpen,
  title = 'Export',
  description,
  onCancel,
  onConfirm
}) => {
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setShowPassword(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm?.(password);
  };

  const isEncrypted = password.trim().length > 0;

  return (
    <Dialog title={title} description={description} onClose={() => onCancel?.()}>
      <form onSubmit={handleSubmit}>
        <div className="dialog-body">
          <p>
            Leave the password blank to export normally. Set one to create a
            password-protected <strong>.enc.csv</strong> file.
          </p>
          <div>
            <label className="form-label" htmlFor="export-password">Password (optional)</label>
            <div className="flex items-center gap-2">
              <input
                id="export-password"
                data-autofocus
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password to encrypt"
                className="field flex-1"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="btn-icon"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {isEncrypted && (
            <p className="text-xs text-gray-600">The password cannot be recovered. Keep it somewhere safe.</p>
          )}
        </div>
        <div className="dialog-footer">
          <button type="button" onClick={onCancel} className="btn-terminal">Cancel</button>
          <button type="submit" className="btn-terminal btn-terminal-primary">
            {isEncrypted ? 'Export Encrypted' : 'Export'}
          </button>
        </div>
      </form>
    </Dialog>
  );
};

export default ExportPasswordDialog;
