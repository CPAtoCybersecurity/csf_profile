import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import useOrgProfileStore, { EMPTY_PROFILE } from '../stores/orgProfileStore';
import { INFRA_PRESET_LABELS } from '../utils/infraPresets';
import Dialog from './ui/Dialog';

/**
 * Optional org-profile mini-wizard. Five questions, every one skippable,
 * "Skip all" always visible — this NEVER gates any other flow. Answers are
 * stored only in this browser and are excluded from share exports
 * unconditionally (see PRIVATE_DATA.md).
 */

const SIZE_BANDS = ['1–49', '50–249', '250–999', '1,000–4,999', '5,000+'];

// Cloud, email, and chat selections drive DETERMINISTIC procedure tailoring
// (canned substitutions, no AI) — see utils/stackTailorMaps.js. The preset
// list lives in utils/infraPresets.js so the assessment wizard's Environment
// step can read the same source of truth; the persisted token stays the label.

// Naming a specific EDR product here enables an exact SentinelOne→product
// swap in tailored procedures; the generic 'EDR' chip neutralizes instead.
const TOOL_PRESETS = [
  'EDR', 'SIEM', 'IdP / SSO', 'MFA', 'Vulnerability scanner', 'DLP', 'Backup / DR', 'Firewall / SASE',
  'CrowdStrike Falcon', 'Microsoft Defender for Endpoint', 'SentinelOne'
];

const ChipPicker = ({ presets, value, onChange, placeholder }) => {
  const [draft, setDraft] = useState('');
  const add = (chip) => {
    const c = chip.trim();
    if (c && !value.includes(c)) onChange([...value, c]);
    setDraft('');
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-2">
        {presets.filter((p) => !value.includes(p)).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => add(p)}
            className="px-2 py-1 text-xs rounded-full border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            + {p}
          </button>
        ))}
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {value.map((chip) => (
            <span key={chip} className="px-2 py-1 text-xs rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 flex items-center gap-1">
              {chip}
              <button type="button" onClick={() => onChange(value.filter((c) => c !== chip))} aria-label={`Remove ${chip}`}>
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(draft);
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field w-full"
      />
    </div>
  );
};

const OrgProfileWizard = ({ onClose }) => {
  const savedProfile = useOrgProfileStore((s) => s.profile);
  const saveProfile = useOrgProfileStore((s) => s.saveProfile);
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState({ ...EMPTY_PROFILE, ...(savedProfile || {}) });

  const patch = (fields) => setDraft((d) => ({ ...d, ...fields }));

  const finish = () => {
    saveProfile(draft);
    toast.success('Organization profile saved (stored only in this browser)');
    onClose();
  };

  const steps = [
    {
      title: 'What kind of business is it?',
      body: (
        <div className="space-y-3">
          <div>
            <label className="form-label" htmlFor="org-orgName">Organization name</label>
            <input
              id="org-orgName"
              type="text"
              value={draft.orgName}
              onChange={(e) => patch({ orgName: e.target.value })}
              placeholder="e.g. Northwind Insurance"
              className="field w-full"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Used to substitute the case study's fictional "Alma Security" in attached procedures.
            </p>
          </div>
          <div>
            <label className="form-label" htmlFor="org-industry">Industry / what the business does</label>
            <input
              id="org-industry"
              type="text"
              value={draft.industry}
              onChange={(e) => patch({ industry: e.target.value })}
              placeholder="e.g. regional health insurer; B2B SaaS; manufacturing"
              className="field w-full"
            />
          </div>
        </div>
      )
    },
    {
      title: 'How big is the organization?',
      body: (
        <div className="space-y-2">
          {SIZE_BANDS.map((band) => (
            <label key={band} className="flex items-center gap-3 p-2 border dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700">
              <input
                type="radio"
                name="sizeBand"
                checked={draft.sizeBand === band}
                onChange={() => patch({ sizeBand: band })}
              />
              <span className="text-sm dark:text-white">{band} people</span>
            </label>
          ))}
        </div>
      )
    },
    {
      title: 'Key IT infrastructure?',
      body: (
        <ChipPicker
          presets={INFRA_PRESET_LABELS}
          value={draft.infrastructure}
          onChange={(infrastructure) => patch({ infrastructure })}
          placeholder="Add your own and press Enter…"
        />
      )
    },
    {
      title: 'Security tools in use?',
      body: (
        <ChipPicker
          presets={TOOL_PRESETS}
          value={draft.securityTools}
          onChange={(securityTools) => patch({ securityTools })}
          placeholder="e.g. CrowdStrike, Splunk, Okta — press Enter to add…"
        />
      )
    },
    {
      title: 'Crown jewels — your highest-value assets?',
      body: (
        <div className="space-y-2">
          <ChipPicker
            presets={[]}
            value={draft.crownJewels}
            onChange={(crownJewels) => patch({ crownJewels })}
            placeholder="e.g. customer PII database, payment platform — press Enter to add…"
          />
          <div className="callout callout-warning text-xs">
            This profile — especially crown jewels and tooling — is sensitive. It stays in this
            browser's local storage, is <strong>never included in share exports</strong> (tailored
            procedure text is swapped back to the community version), and rides complete backups
            only. Password-protect backups that carry it.
          </div>
        </div>
      )
    }
  ];

  const current = steps[step - 1];
  const isLast = step === steps.length;

  return (
    <Dialog title="Organization profile" onClose={onClose}>
        <div className="dialog-body">
          <div className="flex items-center gap-1 mb-4" aria-hidden="true">
            {steps.map((item, i) => (
              <div
                key={item.title}
                className="flex-1"
                style={{ height: 4, borderRadius: 2, background: i < step ? 'var(--accent)' : 'var(--border-color)' }}
              />
            ))}
          </div>
          <h3 className="font-medium text-gray-900 mb-3">
            {step}. {current.title} <span className="text-xs font-normal text-gray-500">(optional)</span>
          </h3>
          {current.body}
        </div>

        <div className="dialog-footer justify-between">
          <button
            type="button"
            onClick={onClose}
            className="btn-terminal"
            title="Close without saving — you can set this up any time in Settings"
          >
            Skip all
          </button>
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="btn-terminal"
              >
                <ChevronLeft size={14} /> Back
              </button>
            )}
            {!isLast && (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="btn-terminal"
                title="Skip this question"
              >
                Skip
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={finish}
                className="btn-terminal btn-terminal-primary"
              >
                Save profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="btn-terminal btn-terminal-primary"
              >
                Next <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>
    </Dialog>
  );
};

export default OrgProfileWizard;
