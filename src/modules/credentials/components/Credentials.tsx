import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiCopy,
  FiEdit2,
  FiExternalLink,
  FiEye,
  FiEyeOff,
  FiFolder,
  FiKey,
  FiLock,
  FiPlus,
  FiSearch,
  FiTrash2,
  FiUnlock,
} from "react-icons/fi";

import {
  createCredential,
  deleteCredential,
  errorMessage,
  fetchCredentials,
  lockVault,
  needsVerification,
  revealCredential,
  updateCredential,
  type Credential,
  type CredentialInput,
  type CredentialSecret,
} from "../../../core/actions/credentialAction";
import { fetchAllExistProjects } from "../../../core/actions/spAction";
import { useSnackbar } from "../../../contexts/SnackbarContext";
import Dialoge from "../../../presentation/Dialog";
import RxSpinner from "../../../presentation/RxSpinner";
import CredentialFormModal, { type ProjectOption } from "./CredentialFormModal";
import VerifyCodeModal from "./VerifyCodeModal";

const MASK = "••••••••••";

const countdown = (ms: number) => {
  const s = Math.max(Math.ceil(ms / 1000), 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The signed-in person's own credentials. Nobody else's are ever listed. */
export default function Credentials() {
  const { showSnackbar } = useSnackbar();
  const [list, setList] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");

  // Confidential credentials are open for this session until then.
  const [unlockedUntil, setUnlockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const unlocked = unlockedUntil !== null && unlockedUntil > now;

  const [secrets, setSecrets] = useState<Record<string, CredentialSecret>>({});
  const [shown, setShown] = useState<Set<string>>(new Set());

  const [form, setForm] = useState<{ id?: string; initial?: CredentialInput } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Credential | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  // What to do once the emailed code is accepted.
  const pending = useRef<(() => void) | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetchCredentials();
      setList(res.credentials ?? []);
      setUnlockedUntil(res.unlockedUntil ? new Date(res.unlockedUntil).getTime() : null);
    } catch (e) {
      showSnackbar({ message: errorMessage(e, "Couldn't load your credentials"), severity: "error" });
    } finally {
      setLoading(false);
    }
  }, [showSnackbar]);

  useEffect(() => {
    void load();
    fetchAllExistProjects()
      .then((res) =>
        setProjects(
          ((res?.data ?? []) as { id: string; name: string }[]).map((p) => ({ id: String(p.id), name: p.name }))
        )
      )
      .catch(() => undefined);
  }, [load]);

  // Tick while unlocked, for the countdown and to lock again on time.
  useEffect(() => {
    if (unlockedUntil === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [unlockedUntil]);

  // Once the unlock runs out, forget every confidential secret on screen.
  const confidentialIds = useMemo(() => new Set(list.filter((c) => c.isConfidential).map((c) => c.id)), [list]);
  const forgetConfidential = useCallback(() => {
    setSecrets((s) => Object.fromEntries(Object.entries(s).filter(([id]) => !confidentialIds.has(id))));
    setShown((s) => new Set([...s].filter((id) => !confidentialIds.has(id))));
  }, [confidentialIds]);

  useEffect(() => {
    if (unlockedUntil !== null && unlockedUntil <= now) {
      setUnlockedUntil(null);
      forgetConfidential();
    }
  }, [now, unlockedUntil, forgetConfidential]);

  const askForCode = (then: () => void) => {
    pending.current = then;
    setVerifyOpen(true);
  };

  // Runs `action`, asking for the emailed code first when it is needed.
  const guarded = (cred: Credential, action: () => Promise<void>) => {
    const run = () =>
      action().catch((e) => {
        if (needsVerification(e)) {
          setUnlockedUntil(null);
          askForCode(run);
        } else {
          showSnackbar({ message: errorMessage(e, "Something went wrong"), severity: "error" });
        }
      });
    if (cred.isConfidential && !unlocked) askForCode(run);
    else void run();
  };

  const secretOf = async (cred: Credential) => {
    if (secrets[cred.id]) return secrets[cred.id];
    const s = await revealCredential(cred.id);
    setSecrets((all) => ({ ...all, [cred.id]: s }));
    return s;
  };

  const toggleShown = (cred: Credential) => {
    if (shown.has(cred.id)) {
      setShown((s) => {
        const next = new Set(s);
        next.delete(cred.id);
        return next;
      });
      return;
    }
    guarded(cred, async () => {
      await secretOf(cred);
      setShown((s) => new Set(s).add(cred.id));
    });
  };

  const copy = (cred: Credential, field: "username" | "secret") =>
    guarded(cred, async () => {
      const s = await secretOf(cred);
      await navigator.clipboard.writeText(s[field]);
      showSnackbar({ message: field === "secret" ? "Password copied" : "Username copied", severity: "success" });
    });

  const openEdit = (cred: Credential) =>
    guarded(cred, async () => {
      const s = await secretOf(cred);
      setForm({
        id: cred.id,
        initial: {
          title: cred.title,
          url: cred.url,
          username: s.username,
          secret: s.secret,
          notes: s.notes,
          project_id: cred.projectId,
          is_confidential: cred.isConfidential,
        },
      });
    });

  const save = async (data: CredentialInput) => {
    setSaving(true);
    try {
      if (form?.id) {
        await updateCredential(form.id, data);
        // The cached secret may be stale now.
        const id = form.id;
        setSecrets((s) => {
          const next = { ...s };
          delete next[id];
          return next;
        });
        setShown((s) => {
          const next = new Set(s);
          next.delete(id);
          return next;
        });
      } else {
        await createCredential(data);
      }
      setForm(null);
      showSnackbar({ message: form?.id ? "Credential updated" : "Credential saved", severity: "success" });
      await load();
    } catch (e) {
      if (needsVerification(e)) {
        setUnlockedUntil(null);
        askForCode(() => void save(data));
      } else {
        showSnackbar({ message: errorMessage(e, "Couldn't save the credential"), severity: "error" });
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    const cred = deleting;
    if (!cred) return;
    setDeleting(null);
    guarded(cred, async () => {
      await deleteCredential(cred.id);
      setList((l) => l.filter((c) => c.id !== cred.id));
      showSnackbar({ message: "Credential deleted", severity: "success" });
    });
  };

  const lockNow = async () => {
    await lockVault().catch(() => undefined);
    setUnlockedUntil(null);
    forgetConfidential();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter(
      (c) =>
        (!projectFilter || (projectFilter === "none" ? !c.projectId : c.projectId === projectFilter)) &&
        (!q ||
          c.title.toLowerCase().includes(q) ||
          c.url.toLowerCase().includes(q) ||
          (c.projectName ?? "").toLowerCase().includes(q) ||
          (c.username ?? "").toLowerCase().includes(q))
    );
  }, [list, search, projectFilter]);

  const usedProjects = useMemo(() => {
    const seen = new Map<string, string>();
    list.forEach((c) => c.projectId && seen.set(c.projectId, c.projectName ?? "Project"));
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [list]);

  return (
    <div className="cv-page">
      <header className="cv-head">
        <div>
          <h2>
            <FiKey /> Credentials
          </h2>
          <p>Only you can see what you save here. Confidential ones need a code from your email to open.</p>
        </div>
        <div className="cv-head__actions">
          {unlocked ? (
            <button type="button" className="cv-status cv-status--open" onClick={lockNow} title="Lock now">
              <FiUnlock /> Unlocked · {countdown((unlockedUntil ?? 0) - now)} <span>Lock</span>
            </button>
          ) : (
            <button
              type="button"
              className="cv-status"
              onClick={() => askForCode(() => undefined)}
              title="Unlock confidential credentials"
            >
              <FiLock /> Confidential locked
            </button>
          )}
          <button type="button" className="cv-btn cv-btn--primary" onClick={() => setForm({})}>
            <FiPlus /> Add credential
          </button>
        </div>
      </header>

      <div className="cv-toolbar">
        <label className="cv-search">
          <FiSearch />
          <input
            placeholder="Search by name, URL, project or username"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Filter by project">
          <option value="">All projects</option>
          <option value="none">No project</option>
          {usedProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="cv-empty">
          <RxSpinner size={56} fullscreen={false} />
        </div>
      ) : !list.length ? (
        <div className="cv-empty">
          <FiKey className="cv-empty__icon" />
          <p>No credentials saved yet</p>
          <button type="button" className="cv-btn cv-btn--primary" onClick={() => setForm({})}>
            <FiPlus /> Add your first credential
          </button>
        </div>
      ) : !filtered.length ? (
        <div className="cv-empty">
          <p>Nothing matches your search</p>
        </div>
      ) : (
        <ul className="cv-grid">
          {filtered.map((c) => {
            const isShown = shown.has(c.id);
            const s = secrets[c.id];
            const locked = c.isConfidential && !unlocked;
            const username = isShown && s ? s.username : c.username;
            return (
              <li key={c.id} className={`cv-card${c.isConfidential ? " cv-card--confidential" : ""}`}>
                <div className="cv-card__head">
                  <div className="cv-card__title">
                    <h3 title={c.title}>{c.title}</h3>
                    {c.isConfidential && (
                      <span className="cv-badge" title="Needs a code from your email">
                        {locked ? <FiLock /> : <FiUnlock />} Confidential
                      </span>
                    )}
                  </div>
                  <div className="cv-card__tools">
                    <button type="button" className="cv-icon-btn" onClick={() => openEdit(c)} aria-label={`Edit ${c.title}`} title="Edit">
                      <FiEdit2 />
                    </button>
                    <button
                      type="button"
                      className="cv-icon-btn cv-icon-btn--danger"
                      onClick={() => (locked ? guarded(c, async () => setDeleting(c)) : setDeleting(c))}
                      aria-label={`Delete ${c.title}`}
                      title="Delete"
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </div>

                <div className="cv-card__meta">
                  {c.projectName && (
                    <span className="cv-chip">
                      <FiFolder /> {c.projectName}
                    </span>
                  )}
                  {c.url && (
                    <a
                      className="cv-link"
                      href={/^https?:\/\//i.test(c.url) ? c.url : `https://${c.url}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={c.url}
                    >
                      <FiExternalLink /> {c.url.replace(/^https?:\/\//i, "")}
                    </a>
                  )}
                </div>

                <dl className="cv-fields">
                  <div>
                    <dt>Username</dt>
                    <dd>
                      <span className={username ? "" : "cv-masked"}>{username || (c.isConfidential ? MASK : "—")}</span>
                      {(username || c.isConfidential) && (
                        <button type="button" className="cv-icon-btn" onClick={() => copy(c, "username")} aria-label="Copy username" title="Copy">
                          <FiCopy />
                        </button>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Password</dt>
                    <dd>
                      <span className={isShown ? "cv-mono" : "cv-masked"}>{isShown && s ? s.secret : MASK}</span>
                      <button
                        type="button"
                        className="cv-icon-btn"
                        onClick={() => toggleShown(c)}
                        aria-label={isShown ? "Hide password" : "Show password"}
                        title={isShown ? "Hide" : "Show"}
                      >
                        {isShown ? <FiEyeOff /> : <FiEye />}
                      </button>
                      <button type="button" className="cv-icon-btn" onClick={() => copy(c, "secret")} aria-label="Copy password" title="Copy">
                        <FiCopy />
                      </button>
                    </dd>
                  </div>
                  {isShown && s?.notes && (
                    <div className="cv-fields__notes">
                      <dt>Notes</dt>
                      <dd>{s.notes}</dd>
                    </div>
                  )}
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      <CredentialFormModal
        open={form !== null}
        initial={form?.initial}
        projects={projects}
        saving={saving}
        onClose={() => setForm(null)}
        onSave={save}
      />

      <VerifyCodeModal
        open={verifyOpen}
        onClose={() => {
          setVerifyOpen(false);
          pending.current = null;
        }}
        onVerified={(until) => {
          setUnlockedUntil(new Date(until).getTime());
          setNow(Date.now());
          setVerifyOpen(false);
          const next = pending.current;
          pending.current = null;
          next?.();
        }}
      />

      <Dialoge
        open={!!deleting}
        data="delete"
        title="Delete credential"
        message={`Delete "${deleting?.title ?? ""}"? This can't be undone.`}
        confirmLabel="Yes, delete"
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
