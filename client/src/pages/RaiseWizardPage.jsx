import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Link2,
  Paperclip,
  Trash2
} from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { StatusChip } from '../components/Markers.jsx';
import { UploadFailedState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ApiError, apiFetch } from '../lib/api.js';

export function RaiseWizardPage() {
  const { meta, handleApiError } = useAuth();
  const navigate = useNavigate();

  const packages = meta?.packages || [];
  const categories = meta?.categories || [];
  const maxUploadMb = meta?.uploadLimits?.maxUploadMb ?? 5;

  const [step, setStep] = useState(1);
  const [packageId, setPackageId] = useState('');
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');

  const [duplicates, setDuplicates] = useState([]);
  const [checkingDupes, setCheckingDupes] = useState(false);
  const [confirmDuplicates, setConfirmDuplicates] = useState(false);
  const [duplicateReason, setDuplicateReason] = useState('');
  const [linkingId, setLinkingId] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [uploadError, setUploadError] = useState('');

  const handleFileAdd = (e) => {
    setUploadError('');
    const picked = Array.from(e.target.files || []);
    const maxBytes = maxUploadMb * 1024 * 1024;
    const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);
    const valid = [];

    for (const file of picked) {
      if (file.size > maxBytes) {
        setUploadError(`"${file.name}" exceeds the ${maxUploadMb} MB limit.`);
        continue;
      }
      if (!allowedTypes.has(file.type)) {
        setUploadError(`"${file.name}" must be a PDF, JPG, or PNG file.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length > 0) {
      setFiles((prev) => [...prev, ...valid]);
    }
    e.target.value = '';
  };

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const goToStep2 = () => {
    setError('');
    if (!packageId || !category) {
      setError('Select both a package and a category to continue.');
      return;
    }
    setStep(2);
  };

  const goToStep3 = async () => {
    setError('');
    if (subject.trim().length < 3) {
      setError('Subject must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Description must be at least 5 characters.');
      return;
    }

    setStep(3);
    setCheckingDupes(true);
    try {
      const res = await apiFetch('/grievances/check-duplicates', {
        method: 'POST',
        body: JSON.stringify({
          packageId: Number(packageId),
          category,
          subject: subject.trim()
        })
      });
      setDuplicates(res.duplicates || []);
    } catch (err) {
      handleApiError(err);
      setDuplicates([]);
    } finally {
      setCheckingDupes(false);
    }
  };

  const handleLinkToExisting = async (targetId) => {
    setError('');
    setLinkingId(targetId);
    try {
      const noteText = `${subject.trim()}\n\n${description.trim()}${
        reference.trim() ? `\nReference: ${reference.trim()}` : ''
      }`;
      await apiFetch(`/grievances/${targetId}/link-note`, {
        method: 'POST',
        body: JSON.stringify({ body: noteText })
      });
      navigate(`/grievances/${targetId}`);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof ApiError ? err.reason : 'Could not link to existing grievance.');
    } finally {
      setLinkingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setUploadError('');

    if (duplicates.length > 0 && (!confirmDuplicates || !duplicateReason.trim())) {
      setError('Similar grievances exist. Link to one above, or confirm and give a reason to raise anyway.');
      return;
    }

    const parsedAmount = amount.trim() === '' ? null : Number(amount);
    if (parsedAmount !== null && (!Number.isFinite(parsedAmount) || parsedAmount < 0)) {
      setError('Claim amount must be a valid non-negative number.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch('/grievances', {
        method: 'POST',
        body: JSON.stringify({
          packageId: Number(packageId),
          category,
          subject: subject.trim(),
          description: description.trim(),
          amount: parsedAmount,
          reference: reference.trim() || null,
          ...(duplicates.length > 0
            ? { confirmDuplicates: true, duplicateReason: duplicateReason.trim() }
            : {})
        })
      });

      const grievanceId = created.grievance.id;
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        try {
          await apiFetch(`/grievances/${grievanceId}/attachments`, {
            method: 'POST',
            body: formData
          });
        } catch (uploadErr) {
          setUploadError(
            uploadErr instanceof ApiError
              ? uploadErr.reason
              : `Grievance created, but "${file.name}" failed to upload.`
          );
          navigate(`/grievances/${grievanceId}`);
          return;
        }
      }

      navigate(`/grievances/${grievanceId}`);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof ApiError ? err.reason : 'Could not submit grievance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <Link
          to="/grievances"
          className="inline-flex min-h-[44px] items-center gap-2 text-label-lg text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to my grievances
        </Link>

        <h1 className="mt-2 font-serif text-headline-lg text-ink">Raise a grievance</h1>

        <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Wizard steps">
          {[
            { num: 1, label: 'Package & category' },
            { num: 2, label: 'Details & files' },
            { num: 3, label: 'Reference & submit' }
          ].map((s) => (
            <li
              key={s.num}
              className={`rounded-md border px-3 py-2 text-label-md ${
                step === s.num
                  ? 'border-primary bg-primary-light text-primary'
                  : step > s.num
                    ? 'border-primary/40 bg-sheet text-ink'
                    : 'border-line bg-surface-container-low text-ink-muted'
              }`}
            >
              <span className="block text-label-sm">Step {s.num}</span>
              <span className="truncate">{s.label}</span>
            </li>
          ))}
        </ol>

        {error && (
          <div
            className="mt-4 rounded-md border border-error/30 bg-error-light px-4 py-3 text-body-sm text-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {uploadError && (
          <div className="mt-4">
            <UploadFailedState reason={uploadError} maxUploadMb={maxUploadMb} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 rounded-lg border border-line bg-sheet p-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label htmlFor="wiz-package" className="block text-label-lg text-ink">
                  Contract package
                </label>
                <select
                  id="wiz-package"
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
                >
                  <option value="">Select a package…</option>
                  {packages.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-label-lg text-ink">Category</span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {categories.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        aria-pressed={active}
                        className={`flex min-h-[44px] items-center justify-between rounded-md border px-3.5 py-2.5 text-left text-body-md capitalize transition ${
                          active
                            ? 'border-primary bg-primary-light font-semibold text-primary'
                            : 'border-line bg-surface-container-low text-ink hover:bg-surface-container'
                        }`}
                      >
                        <span>{cat}</span>
                        {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={goToStep2}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <label htmlFor="wiz-subject" className="block text-label-lg text-ink">
                  Subject
                </label>
                <input
                  id="wiz-subject"
                  type="text"
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary of the issue"
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wiz-description" className="block text-label-lg text-ink">
                  Description
                </label>
                <textarea
                  id="wiz-description"
                  rows={5}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the issue, dates, and what resolution you are seeking"
                  className="mt-1.5 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wiz-files" className="block text-label-lg text-ink">
                  Supporting files (optional)
                </label>
                <p className="mt-0.5 text-body-sm text-ink-muted">
                  PDF, JPG, or PNG up to {maxUploadMb} MB each.
                </p>
                <input
                  id="wiz-files"
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleFileAdd}
                  className="mt-2 block w-full text-body-sm text-ink file:mr-3 file:min-h-[44px] file:rounded-md file:border file:border-line file:bg-surface-container-low file:px-4 file:py-2 file:text-label-md file:text-ink"
                />
                {files.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {files.map((f, idx) => (
                      <li
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between rounded-md border border-line bg-surface-container-low px-3 py-2 text-body-sm"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Paperclip className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">{f.name}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          aria-label={`Remove ${f.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-error"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep(1);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={goToStep3}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wiz-reference" className="block text-label-lg text-ink">
                    Reference number (optional)
                  </label>
                  <input
                    id="wiz-reference"
                    type="text"
                    maxLength={120}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. IPC-14 or RFI-209"
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="wiz-amount" className="block text-label-lg text-ink">
                    Claim amount in INR (optional)
                  </label>
                  <input
                    id="wiz-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 480000"
                    className="mt-1.5 min-h-[44px] w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {checkingDupes && (
                <p className="text-body-sm text-ink-muted">Checking for similar recent grievances…</p>
              )}

              {!checkingDupes && duplicates.length > 0 && (
                <div className="rounded-lg border border-tertiary/50 bg-tertiary-light p-4">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-tertiary" aria-hidden="true" />
                    <div className="flex-1">
                      <h2 className="font-serif text-headline-sm text-ink">
                        Similar grievances found in the last 30 days
                      </h2>
                      <p className="mt-1 text-body-sm text-ink-muted">
                        You can add your details as a note to an existing grievance, or confirm why
                        this should be raised separately.
                      </p>

                      <ul className="mt-3 space-y-2">
                        {duplicates.map((d) => (
                          <li
                            key={d.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-sheet p-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-label-md text-ink-muted">
                                  {d.number}
                                </span>
                                <StatusChip status={d.status} />
                              </div>
                              <p className="mt-1 truncate text-body-sm font-semibold text-ink">
                                {d.subject}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={linkingId === d.id}
                              onClick={() => handleLinkToExisting(d.id)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-primary bg-primary-light px-3 py-2 text-label-md text-primary transition hover:bg-primary hover:text-on-primary"
                            >
                              <Link2 className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {linkingId === d.id ? 'Linking…' : 'Link & add note'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-4 space-y-2 border-t border-tertiary/30 pt-3">
                        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-body-sm font-semibold text-ink">
                          <input
                            type="checkbox"
                            checked={confirmDuplicates}
                            onChange={(e) => setConfirmDuplicates(e.target.checked)}
                            className="h-4 w-4 accent-primary"
                          />
                          <span>Raise a separate grievance anyway</span>
                        </label>
                        {confirmDuplicates && (
                          <textarea
                            rows={2}
                            value={duplicateReason}
                            onChange={(e) => setDuplicateReason(e.target.value)}
                            placeholder="Explain why this is distinct from the similar grievances above"
                            className="w-full rounded-md border border-outline-variant bg-sheet px-3 py-2 text-body-sm text-ink"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep(2);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting || checkingDupes}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-6 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container disabled:opacity-50"
                >
                  <span>{submitting ? 'Submitting…' : 'Submit grievance'}</span>
                  <Check className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </AppShell>
  );
}
