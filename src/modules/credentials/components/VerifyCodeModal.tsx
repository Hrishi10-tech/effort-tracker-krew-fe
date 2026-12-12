import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FiLock, FiMail, FiX } from "react-icons/fi";

import { errorMessage, sendVaultCode, verifyVaultCode } from "../../../core/actions/credentialAction";

type Props = {
  open: boolean;
  onClose: () => void;
  onVerified: (unlockedUntil: string) => void;
};

/** Emails a 6-digit code and checks it, unlocking confidential credentials. */
export default function VerifyCodeModal({ open, onClose, onVerified }: Props) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setSentTo(null);
      setCode("");
      setError("");
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await sendVaultCode();
      setSentTo(res.email);
      setCode("");
      setTimeout(() => input.current?.focus(), 50);
    } catch (e) {
      setError(errorMessage(e, "Couldn't send the code"));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const res = await verifyVaultCode(code);
      onVerified(res.unlockedUntil);
    } catch (err) {
      setError(errorMessage(err, "Couldn't verify the code"));
      setCode("");
    } finally {
      setBusy(false);
    }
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
          <motion.div
            className="cv-modal cv-modal--narrow"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cv-verify-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
          >
            <header className="cv-modal__head">
              <h3 id="cv-verify-title">
                <FiLock /> Unlock confidential credentials
              </h3>
              <button type="button" className="cv-icon-btn" onClick={onClose} aria-label="Close">
                <FiX />
              </button>
            </header>

            {!sentTo ? (
              <div className="cv-modal__body">
                <p className="cv-muted">
                  We'll email you a 6-digit code. Entering it unlocks your confidential credentials on this device for
                  10 minutes.
                </p>
                {error && <p className="cv-error">{error}</p>}
                <footer className="cv-modal__foot">
                  <button type="button" className="cv-btn" onClick={onClose}>
                    Cancel
                  </button>
                  <button type="button" className="cv-btn cv-btn--primary" onClick={send} disabled={busy}>
                    <FiMail /> {busy ? "Sending…" : "Email me a code"}
                  </button>
                </footer>
              </div>
            ) : (
              <form className="cv-modal__body" onSubmit={verify}>
                <p className="cv-muted">
                  Enter the code sent to <b>{sentTo}</b>. It expires in 10 minutes.
                </p>
                <input
                  ref={input}
                  className="cv-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="••••••"
                  aria-label="6-digit code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                {error && <p className="cv-error">{error}</p>}
                <footer className="cv-modal__foot">
                  <button type="button" className="cv-btn cv-btn--link" onClick={send} disabled={busy}>
                    Resend code
                  </button>
                  <button type="submit" className="cv-btn cv-btn--primary" disabled={busy || code.length !== 6}>
                    {busy ? "Checking…" : "Verify"}
                  </button>
                </footer>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
