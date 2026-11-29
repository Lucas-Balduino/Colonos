import { useEffect, useState } from "react";
import type { TurnClock } from "../core/types.ts";

/** Whole seconds left on an online turn clock, ticking locally. */
export function useSecondsLeft(clock: TurnClock | undefined): number | null {
  const endsAt = clock?.endsAt;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === undefined) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (endsAt === undefined) return null;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** The last stretch of a clock, when the person is warned. */
export function isRunningOut(clock: TurnClock, seconds: number): boolean {
  return seconds <= Math.min(20, Math.ceil(clock.totalMs / 3000));
}

export function formatSeconds(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Countdown beside the name of whoever the table is waiting on. */
export function ClockBadge({ clock }: { clock: TurnClock }) {
  const seconds = useSecondsLeft(clock);
  if (seconds === null) return null;
  const low = isRunningOut(clock, seconds);
  return (
    <span
      className={`px-1 text-[10px] leading-tight tabular-nums ${low ? "bg-[#7a1f16] text-[#ffd9c9]" : "text-[#e0b33a]"}`}
      title="Tempo para jogar. Quando acaba, um bot joga essa vez."
    >
      {formatSeconds(seconds)}
    </span>
  );
}

/** Your own clock is almost out: say so plainly, over the board. */
export function ClockWarningBanner({ clock }: { clock: TurnClock }) {
  const seconds = useSecondsLeft(clock);
  if (seconds === null || !isRunningOut(clock, seconds)) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-[80] flex justify-center px-4 md:top-3">
      <p data-clock-warning className="wood-panel border-[#c44536] px-4 py-2 text-center text-sm">
        <span className="text-[#ffb59e]">Seu tempo acaba em {seconds} s.</span> Jogue, ou um bot joga essa vez por você.
      </p>
    </div>
  );
}

/** The bot kept your seat after your time ran out a few times. */
export function AutopilotBanner({ onBack }: { onBack: () => void }) {
  return (
    <div className="fixed inset-x-0 top-14 z-[80] flex justify-center px-4 md:top-3">
      <div data-autopilot className="wood-panel flex items-center gap-3 px-4 py-2 text-sm">
        <span>Um bot está jogando por você.</span>
        <button type="button" className="pixel-btn px-3 py-1 text-xs" onClick={onBack}>
          Voltar a jogar
        </button>
      </div>
    </div>
  );
}
