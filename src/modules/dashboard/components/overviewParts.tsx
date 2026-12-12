import { useEffect, useState } from "react";

import RxSpinner from "../../../presentation/RxSpinner";

export function Card({
  title,
  aside,
  className = "",
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`dso-card ${className}`}>
      <header className="dso-card__head">
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

export const Empty = ({ text }: { text: string }) => <p className="dso-empty">{text}</p>;

export const Loading = () => (
  <div className="dso-loading">
    <RxSpinner size={56} fullscreen={false} />
  </div>
);

/** Counts each number in `value` up from 0 when it first shows or changes ("45%", "9/9", "49h"). */
export function CountUp({ value, duration = 900 }: { value: string | number; duration?: number }) {
  const text = String(value);
  // Clock-style values ("10:00") would lose their zero padding; show them as they are.
  const animate = !text.includes(":") && /\d/.test(text);
  const [progress, setProgress] = useState(animate ? 0 : 1);

  useEffect(() => {
    if (!animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setProgress(1);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      setProgress(1 - Math.pow(1 - t, 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    setProgress(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, animate, duration]);

  if (progress >= 1) return <>{text}</>;
  const counted = text.replace(/\d+(\.\d+)?/g, (n) => {
    const decimals = n.split(".")[1]?.length ?? 0;
    return (Number(n) * progress).toFixed(decimals);
  });
  return <>{counted}</>;
}
