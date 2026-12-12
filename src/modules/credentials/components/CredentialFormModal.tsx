import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FiEye, FiEyeOff, FiLock, FiRefreshCw, FiX } from "react-icons/fi";

import type { CredentialInput } from "../../../core/actions/credentialAction";

export type ProjectOption = { id: string; name: string };

type Props = {
  open: boolean;
  // Absent for a new credential.
  initial?: CredentialInput;
  projects: ProjectOption[];
  saving: boolean;
  onClose: () => void;
  onSave: (data: CredentialInput) => void;
};

const EMPTY: CredentialInput = {
  title: "",
  url: "",
  username: "",
  secret: "",
  notes: "",
  project_id: null,
  is_confidential: false,
};

const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+";

/** A strong random password from the browser's crypto. */
const generatePassword = (length = 20) => {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => CHARSET[b % CHARSET.length]).join("");
};

export default function CredentialFormModal({ open, initial, projects, saving, onClose, onSave }: Props) {
  const [form, setForm] = useState<CredentialInput>(EMPTY);
  const [showSecret, setShowSecret] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setForm(initial ?? EMPTY);
      setShowSecret(false);
      setErrors({});
    }
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const set = <K extends keyof CredentialInput>(key: K, value: CredentialInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.title.trim()) next.title = "Give it a name";
    if (!form.secret.trim()) next.secret = "Enter the password or secret";
    setErrors(next);
    if (Object.keys(next).length) return;
    onSave({ ...form, title: form.title.trim(), url: form.url.trim(), username: form.username.trim() });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cv-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.form
            className="cv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cv-form-title"
            onSubmit={submit}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
          >
            <header className="cv-modal__head">
              <h3 id="cv-form-title">{initial ? "Edit credential" : "Add credential"}</h3>
              <button type="button" className="cv-icon-btn" onClick={onClose} aria-label="Close">
                <FiX />
              </button>
            </header>

            <div className="cv-modal__body cv-form">
              <label className="cv-field">
                <span>Name *</span>
                <input
                  value={form.title}
                  maxLength={150}
                  placeholder="e.g. AWS console – staging"
                  onChange={(e) => set("title", e.target.value)}
                  autoFocus
                />
                {errors.title && <em>{errors.title}</em>}
              </label>

              <div className="cv-form__row">
                <label className="cv-field">
                  <span>Project</span>
                  <select
                    value={form.project_id ?? ""}
                    onChange={(e) => set("project_id", e.target.value || null)}
                  >
                    <option value="">No project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cv-field">
                  <span>URL</span>
                  <input
                    value={form.url}
                    maxLength={500}
                    placeholder="https://"
                    onChange={(e) => set("url", e.target.value)}
                  />
                </label>
              </div>

              <label className="cv-field">
                <span>Username / email</span>
                <input
                  value={form.username}
                  maxLength={500}
                  autoComplete="off"
                  onChange={(e) => set("username", e.target.value)}
                />
              </label>

              <label className="cv-field">
                <span>Password / secret *</span>
                <div className="cv-secret-input">
                  <input
                    type={showSecret ? "text" : "password"}
                    value={form.secret}
                    autoComplete="new-password"
                    onChange={(e) => set("secret", e.target.value)}
                  />
                  <button
                    type="button"
                    className="cv-icon-btn"
                    onClick={() => setShowSecret((s) => !s)}
                    aria-label={showSecret ? "Hide password" : "Show password"}
                    title={showSecret ? "Hide" : "Show"}
                  >
                    {showSecret ? <FiEyeOff /> : <FiEye />}
                  </button>
                  <button
                    type="button"
                    className="cv-icon-btn"
                    onClick={() => {
                      set("secret", generatePassword());
                      setShowSecret(true);
                    }}
                    aria-label="Generate a strong password"
                    title="Generate a strong password"
                  >
                    <FiRefreshCw />
                  </button>
                </div>
                {errors.secret && <em>{errors.secret}</em>}
              </label>

              <label className="cv-field">
                <span>Notes</span>
                <textarea
                  rows={3}
                  value={form.notes}
                  placeholder="API keys, recovery codes, anything else"
                  onChange={(e) => set("notes", e.target.value)}
                />
              </label>

              <label className={`cv-toggle${form.is_confidential ? " is-on" : ""}`}>
                <input
                  type="checkbox"
                  checked={form.is_confidential}
                  onChange={(e) => set("is_confidential", e.target.checked)}
                />
                <FiLock />
                <span>
                  <b>Confidential</b>
                  <small>Viewing, editing or deleting it needs a code emailed to you.</small>
                </span>
              </label>
            </div>

            <footer className="cv-modal__foot">
              <button type="button" className="cv-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="cv-btn cv-btn--primary" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </button>
            </footer>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
