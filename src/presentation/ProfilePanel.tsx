import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { MotionConfig, motion } from "framer-motion";
import {
  FiBriefcase,
  FiClock,
  FiDroplet,
  FiFolder,
  FiGift,
  FiHash,
  FiLogOut,
  FiMail,
  FiPhone,
  FiUser,
  FiUsers,
} from "react-icons/fi";
import SpinLoader from "./SpinLoader";
import { fetchUser } from "../core/actions/spAction";
import type { ProfileData } from "../shared/types/Profile";

const ROLE_LABELS: Record<string, string> = {
  SP: "Super Admin",
  AM: "Admin Manager",
  USER: "Team Member",
  DEVLOPER: "Developer",
};

/** The fields that count towards profile completion, with the name shown when one is missing. */
const COMPLETION_FIELDS: [keyof ProfileData, string][] = [
  ["fullName", "Full name"],
  ["email", "Email"],
  ["dateOfBirth", "Date of birth"],
  ["bloodGroup", "Blood group"],
  ["contactNumber", "Contact number"],
  ["joiningDate", "Joining date"],
  ["department", "Department"],
  ["jobTitle", "Job title"],
  ["employeeId", "Employee ID"],
];

const titleCase = (s: string) =>
  s
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

const initials = (name?: string) =>
  (name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("") || "?";

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** "2024-03-12" → "12 Mar 2024"; anything that is not a date is shown as given. */
function formatDate(value?: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const to24 = (hour: string, period: string) => (Number(hour) % 12) + (period === "PM" ? 12 : 0);

/** "Full-Time (9 AM - 6 PM)" → its label and shift. Null when no schedule is set. */
function parseWorkSchedule(ws?: string) {
  if (!ws) return null;
  const time = ws.match(/(\d{1,2})\s*(AM|PM)\s*-\s*(\d{1,2})\s*(AM|PM)/i);
  const label = ws.match(/^([^(]+)/)?.[1].trim() || ws;
  if (!time) return { label, shift: null };
  const startPeriod = time[2].toUpperCase();
  const endPeriod = time[4].toUpperCase();
  const from = to24(time[1], startPeriod);
  const to = to24(time[3], endPeriod);
  return {
    label,
    shift: {
      start: `${time[1].padStart(2, "0")}:00`,
      startPeriod,
      end: `${time[3].padStart(2, "0")}:00`,
      endPeriod,
      from,
      to,
      hours: (to - from + 24) % 24 || 24,
    },
  };
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};
const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.23, 1, 0.32, 1] as const } },
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Counts from 0 up to `target` once, easing out; jumps straight there when motion is reduced. */
function useCountUp(target: number, duration = 900, delay = 450) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, delay]);
  return value;
}

const Avatar = ({ name, image, className }: { name?: string; image?: string; className: string }) =>
  image ? (
    <img src={image} alt={name} className={`${className} pf-avatar--img`} />
  ) : (
    <span className={className} aria-hidden="true">
      {initials(name)}
    </span>
  );

const Section = ({ title, icon, aside, className = "", children }: {
  title: string;
  icon: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) => (
  <motion.section className={`pf-card pf-sec ${className}`} variants={fadeUp}>
    <h3 className="pf-sec__title">
      <span className="pf-sec__icon">{icon}</span>
      {title}
      {aside !== undefined && <span className="pf-sec__aside">{aside}</span>}
    </h3>
    {children}
  </motion.section>
);

/** A 24-hour track with the shift shaded on it and a marker at the current time. */
const ShiftTrack = ({ from, to }: { from: number; to: number }) => {
  const now = new Date();
  const nowPct = ((now.getHours() + now.getMinutes() / 60) / 24) * 100;
  // An overnight shift wraps past midnight, so it is drawn as two pieces.
  const pieces = to > from ? [[from, to]] : [[from, 24], [0, to]];
  return (
    <div className="pf-track">
      <div className="pf-track__rail">
        {pieces.map(([a, b]) => (
          <span
            key={a}
            className="pf-track__shift"
            style={{ left: `${(a / 24) * 100}%`, width: `${((b - a) / 24) * 100}%` }}
          />
        ))}
        <span className="pf-track__now" style={{ left: `${nowPct}%` }} title="Now" />
      </div>
      <div className="pf-track__ticks" aria-hidden="true">
        <span>12 AM</span>
        <span>6 AM</span>
        <span>12 PM</span>
        <span>6 PM</span>
        <span>12 AM</span>
      </div>
    </div>
  );
};

interface ProfileViewProps {
  userId?: string | number | null;
  onLogout?: () => void;
}

export default function ProfileView({ onLogout }: ProfileViewProps) {
  const [userData, setUserData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetchUser();
        setUserData(res?.data || res);
      } catch {
        setUserData(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const missing = useMemo(
    () => (userData ? COMPLETION_FIELDS.filter(([key]) => !userData[key]).map(([, label]) => label) : []),
    [userData]
  );
  const completion = userData
    ? Math.round(((COMPLETION_FIELDS.length - missing.length) / COMPLETION_FIELDS.length) * 100)
    : 0;
  const shownCompletion = useCountUp(completion);

  if (loading) {
    return <SpinLoader isLoading />;
  }

  if (!userData) {
    return null;
  }

  const displayName = userData.fullName ? titleCase(userData.fullName) : "User";
  const roleLabel = ROLE_LABELS[userData.role?.toUpperCase() ?? ""] ?? userData.role ?? "Member";
  const schedule = parseWorkSchedule(userData.workSchedule);
  const projects = userData.projects ?? [];
  const team = userData.departmentMembers;
  const manager = userData.reportingManager?.fullName ? userData.reportingManager : null;
  const managerName = manager?.fullName ? titleCase(manager.fullName) : "";
  const managerTitle = manager?.job_title || manager?.designation || "Reporting manager";

  const personal: { label: string; value?: string; icon: ReactNode }[] = [
    { label: "Full name", value: userData.fullName && displayName, icon: <FiUser size={14} /> },
    { label: "Email", value: userData.email, icon: <FiMail size={14} /> },
    { label: "Contact number", value: userData.contactNumber, icon: <FiPhone size={14} /> },
    { label: "Date of birth", value: formatDate(userData.dateOfBirth), icon: <FiGift size={14} /> },
    { label: "Blood group", value: userData.bloodGroup, icon: <FiDroplet size={14} /> },
    { label: "Department", value: userData.department, icon: <FiBriefcase size={14} /> },
  ];

  const stats: { label: string; value: string; icon: ReactNode }[] = [
    { label: "Employee ID", value: userData.employeeId || "—", icon: <FiHash size={15} /> },
    { label: "Projects", value: String(projects.length), icon: <FiFolder size={15} /> },
  ];

  // Position in a staggered entrance, read by the CSS as --i.
  const nth = (i: number) => ({ "--i": i }) as CSSProperties;

  return (
    <MotionConfig reducedMotion="user">
    <motion.div className="pf-page pf-page--enter" variants={container} initial="hidden" animate="show">
      <motion.header className="pf-card pf-hero" variants={fadeUp}>
        <div className="pf-hero__cover">
          <span className="pf-hero__orb pf-hero__orb--1" />
          <span className="pf-hero__orb pf-hero__orb--2" />
          <p className="pf-hero__greeting">
            {getGreeting()}, {displayName.split(" ")[0]}
          </p>
        </div>

        <div className="pf-hero__id">
          <div className="pf-hero__avatar">
            <Avatar name={displayName} image={userData.image} className="pf-avatar pf-avatar--lg" />
            <span
              className={`pf-hero__presence${userData.isBlocked ? " pf-hero__presence--off" : ""}`}
              title={userData.isBlocked ? "Blocked" : "Active"}
            />
          </div>

          <div className="pf-hero__who">
            <h2 className="pf-hero__name">{displayName}</h2>
            <div className="pf-hero__meta">
              {userData.jobTitle && <span className="pf-chip pf-chip--role">{userData.jobTitle}</span>}
              <span className={`pf-chip ${userData.isBlocked ? "pf-chip--blocked" : "pf-chip--ok"}`}>
                {userData.isBlocked ? "Blocked" : "Active"}
              </span>
              <span>{[userData.department, roleLabel].filter(Boolean).join(" · ")}</span>
            </div>
          </div>

          <div className="pf-hero__side">
            <div className={`pf-reports${manager ? "" : " pf-reports--none"}`}>
              {manager ? (
                <Avatar name={managerName} image={manager.image} className="pf-avatar pf-avatar--sm" />
              ) : (
                <span className="pf-avatar pf-avatar--sm pf-avatar--ghost">
                  <FiUser size={13} />
                </span>
              )}
              <div className="pf-reports__text">
                <span className="pf-eyebrow">Reports to</span>
                <b>{manager ? managerName : "Not assigned"}</b>
              </div>
            </div>

            {onLogout && (
              <button type="button" onClick={onLogout} className="pf-btn pf-btn--danger">
                <FiLogOut size={15} />
                Sign out
              </button>
            )}
          </div>
        </div>

        <dl className="pf-stats">
          {stats.map((s, i) => (
            <div key={s.label} className="pf-stat" style={nth(i)}>
              <span className="pf-stat__icon">{s.icon}</span>
              <div className="pf-stat__text">
                <dt className="pf-eyebrow">{s.label}</dt>
                <dd className="pf-stat__value">{s.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </motion.header>

      <div className="pf-grid">
        <div className="pf-col">
          <Section title="Personal information" icon={<FiUser size={15} />}>
            <dl className="pf-info">
              {personal.map((p, i) => (
                <div key={p.label} className="pf-info__item" style={nth(i)}>
                  <span className="pf-info__icon">{p.icon}</span>
                  <div className="pf-info__text">
                    <dt>{p.label}</dt>
                    <dd className={p.value ? undefined : "pf-info__empty"}>{p.value || "Not added"}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </Section>

          <Section
            title="Work schedule"
            icon={<FiClock size={15} />}
            aside={schedule && <span className="pf-chip pf-chip--role">{schedule.label}</span>}
          >
            {schedule?.shift ? (
              <>
                <div className="pf-shift">
                  <div className="pf-shift__end">
                    <span className="pf-eyebrow">Starts</span>
                    <span className="pf-shift__time">
                      {schedule.shift.start}
                      <small>{schedule.shift.startPeriod}</small>
                    </span>
                  </div>
                  <span className="pf-shift__len">
                    <span>{schedule.shift.hours} hrs</span>
                  </span>
                  <div className="pf-shift__end pf-shift__end--right">
                    <span className="pf-eyebrow">Ends</span>
                    <span className="pf-shift__time">
                      {schedule.shift.end}
                      <small>{schedule.shift.endPeriod}</small>
                    </span>
                  </div>
                </div>
                <ShiftTrack from={schedule.shift.from} to={schedule.shift.to} />
              </>
            ) : (
              <p className="pf-muted">{schedule ? schedule.label : "No work schedule set yet."}</p>
            )}
          </Section>

          <Section title="Projects" icon={<FiFolder size={15} />} aside={projects.length}>
            {projects.length ? (
              <div className="pf-tags">
                {projects.map((p, i) => (
                  <span key={p.id} className="pf-tag pf-tag--project" style={nth(i)}>
                    {p.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="pf-muted">You are not on any project yet.</p>
            )}
          </Section>
        </div>

        <div className="pf-col">
          <Section title="Reporting line" icon={<FiUsers size={15} />} className="pf-sec--line">
            <ol className="pf-line">
              <li className={`pf-line__node${manager ? "" : " pf-line__node--empty"}`} style={nth(0)}>
                {manager ? (
                  <Avatar name={managerName} image={manager.image} className="pf-avatar pf-avatar--md" />
                ) : (
                  <span className="pf-avatar pf-avatar--md pf-avatar--ghost">
                    <FiUser size={15} />
                  </span>
                )}
                <div className="pf-line__text">
                  <b>{manager ? managerName : "No reporting manager yet"}</b>
                  <small>{manager ? managerTitle : "Ask an admin to assign one"}</small>
                </div>
                <span className="pf-line__tag">Manager</span>
              </li>

              <li className="pf-line__node pf-line__node--you" style={nth(1)}>
                <Avatar name={displayName} image={userData.image} className="pf-avatar pf-avatar--md" />
                <div className="pf-line__text">
                  <b>{displayName}</b>
                  <small>{userData.jobTitle || roleLabel}</small>
                </div>
                <span className="pf-line__tag pf-line__tag--you">You</span>
              </li>

              {team && team.count > 0 && (
                <li className="pf-line__node pf-line__node--team" style={nth(2)}>
                  <div className="pf-stack">
                    {team.members.slice(0, 4).map((m) => (
                      <span key={m.id} className="pf-avatar pf-avatar--xs" title={m.fullName}>
                        {initials(m.fullName).charAt(0)}
                      </span>
                    ))}
                    {team.count > 4 && (
                      <span className="pf-avatar pf-avatar--xs pf-avatar--more">+{team.count - 4}</span>
                    )}
                  </div>
                  <div className="pf-line__text">
                    <b>
                      {team.count} teammate{team.count === 1 ? "" : "s"}
                    </b>
                    <small>{userData.department ? `in ${userData.department}` : "in your department"}</small>
                  </div>
                </li>
              )}
            </ol>
          </Section>

          <motion.section className="pf-card pf-sec" variants={fadeUp}>
            <div className="pf-complete">
              <div
                className="pf-ring"
                style={{ "--p": shownCompletion } as CSSProperties}
                role="img"
                aria-label={`Profile ${completion}% complete`}
              >
                <span>{shownCompletion}%</span>
              </div>
              <div className="pf-complete__text">
                <b>{missing.length ? "Finish your profile" : "Profile complete"}</b>
                <p className="pf-muted">
                  {missing.length
                    ? `${missing.length} detail${missing.length === 1 ? "" : "s"} still missing`
                    : "Every detail is filled in."}
                </p>
              </div>
            </div>
            {missing.length > 0 && (
              <div className="pf-tags">
                {missing.map((m, i) => (
                  <span key={m} className="pf-tag pf-tag--missing" style={nth(i)}>
                    {m}
                  </span>
                ))}
              </div>
            )}
          </motion.section>
        </div>
      </div>
    </motion.div>
    </MotionConfig>
  );
}
