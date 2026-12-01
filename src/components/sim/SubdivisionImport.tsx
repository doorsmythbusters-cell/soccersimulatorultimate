import { useState } from "react";
import { Globe2, Plus, Square, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTINENTS, subdivisionNames, type Continent } from "@/lib/subdivisions";

export function SubdivisionImport({ existing, busy, onImport, onStop }: {
  existing: readonly string[];
  busy: boolean;
  onImport: (names: string[]) => void;
  onStop: () => void;
}) {
  const [continent, setContinent] = useState<Continent>("Europe");
  const [confirmed, setConfirmed] = useState(false);
  const [stopping, setStopping] = useState(false);
  const names = subdivisionNames(continent, existing);
  return <section className="flex flex-col gap-2 border-y border-border py-3" aria-label="Continent subdivisions">
    <h3 className="sim-text flex items-center gap-2 text-sm"><Globe2 size={17} /> Continent subdivisions</h3>
    <select aria-label="Subdivision continent" disabled={busy} value={continent} onChange={(event) => {
      const value = CONTINENTS.find((item) => item === event.target.value);
      if (value) { setContinent(value); setConfirmed(false); }
    }} className="sim-select sim-text h-11 w-full px-3">
      {CONTINENTS.map((item) => <option key={item} value={item}>{item}</option>)}
    </select>
    <p className="sim-text text-xs opacity-70">{continent === "Antarctica" ? "Seven overlapping territorial claims and unclaimed Marie Byrd Land—not official administrative subdivisions." : "ISO 3166-2 states, provinces and other registered subdivisions. Already available nations are skipped."}</p>
    <details className="sim-text text-xs">
      <summary className="cursor-pointer py-2">{names.length.toLocaleString()} to add · Preview names</summary>
      <ul className="max-h-36 overflow-y-auto py-2">{names.map((name) => <li key={name} className="py-1">{name}</li>)}</ul>
    </details>
    <label className="sim-text flex items-start gap-2 text-xs leading-relaxed">
      <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 accent-primary" />
      <span>I understand each new nation uses AI credits. Large imports can take hours. Stop pauses after the current nation.</span>
    </label>
    <div className="sim-subdivision-actions">
    {busy ? <Button variant="sim" disabled={stopping} onClick={() => { setStopping(true); onStop(); }} className="sim-btn-back sim-text">{stopping ? <LoaderCircle size={16} className="animate-spin" /> : <Square size={14} />} {stopping ? "Stopping after current nation…" : "Stop import"}</Button> :
      <Button variant="sim" disabled={!confirmed || !names.length} onClick={() => { setStopping(false); onImport(names); }} className="sim-btn-start sim-text"><Plus size={16} /><span>Add {continent} subdivisions</span></Button>}
    </div>
  </section>;
}