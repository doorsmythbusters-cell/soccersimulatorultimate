import { Flag } from "@/components/sim/Flag";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { flagSrc, type Nation } from "@/lib/nations";

export function DiceButton({ gold, onClick, disabled }: { gold?: boolean; onClick: () => void; disabled?: boolean }) {
  const [roll, setRoll] = useState(0);
  return (
    <Button variant="sim" onClick={() => { setRoll((r) => r + 1); onClick(); }} disabled={disabled} aria-label="Random team" className="sim-dice sim-box flex h-9 w-9 shrink-0 items-center justify-center disabled:opacity-60">
      <svg key={roll} viewBox="0 0 24 24" className="h-6 w-6">
        <rect x="2" y="2" width="20" height="20" rx="4" fill={gold ? "var(--sim-gold)" : "var(--sim-ink)"} />
        {[
          [7, 7],
          [17, 7],
          [12, 12],
          [7, 17],
          [17, 17],
        ].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" fill={gold ? "var(--sim-ink)" : "var(--sim-paper)"} />
        ))}
      </svg>
    </Button>
  );
}

export function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Button variant="sim"
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      title={`${label}: ${checked ? "on" : "off"}`}
      className="group flex min-h-[44px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 px-1 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="sim-text text-nowrap text-xs leading-none sm:text-xl">{label}</span>
      <span className="sim-toggle-track" data-checked={checked} aria-hidden="true">
        <span className="sim-toggle-thumb">{checked ? "✓" : ""}</span>
      </span>
    </Button>
  );
}

export function SpeedSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="sim-panel w-[min(46vw,11rem)] min-w-0 shrink px-3 py-2 text-center sm:w-96 sm:px-6">
      <div className="sim-text text-sm sm:text-3xl">GAME SPEED</div>
      <div className="sim-text hidden justify-between text-[10px] sm:flex sm:text-base">
        <span>SLOW</span>
        <span>FAST</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="sim-range w-full"
        style={{ "--p": `${value}%` } as React.CSSProperties}
        aria-label="Game speed"
      />
    </div>
  );
}

export function NationButton({ nation, onClick, disabled, label }: { nation: Nation; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <Button variant="sim"
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
      className="sim-select sim-text relative flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2 pl-2 pr-6 text-xs disabled:opacity-60 sm:min-h-20 sm:text-base"
    >
      <Flag src={flagSrc(nation)} alt="" className="h-5 w-7 shrink-0  sm:h-7 sm:w-10" />
      <span className="min-w-0 flex-1 text-left leading-tight [overflow-wrap:anywhere]">{nation.name.toUpperCase()}</span>
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs">▼</span>
    </Button>
  );
}

export const delayFromSpeed = (speed: number) => Math.round(1200 - speed * 11.6);
