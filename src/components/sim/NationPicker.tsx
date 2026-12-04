import { Flag } from "@/components/sim/Flag";
import { Button } from "@/components/ui/button";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { X, RotateCcw } from "lucide-react";
import { FIFA_DATE, FIFA_POINTS, flagSrc, type Nation } from "@/lib/nations";
import { recordLabel, strength, type Records } from "@/lib/engine";

const FAV_KEY = "matchday-favorites";
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function RecordLines({ record }: { record?: Records[string] | undefined }) {
  return (
    <span className="block min-w-0 text-xs font-normal leading-relaxed [overflow-wrap:anywhere]">
      <span className="sim-record-win block">Biggest win: {recordLabel(record?.win)}</span>
      <span className="sim-record-loss block">Biggest loss: {recordLabel(record?.loss)}</span>
    </span>
  );
}

const Star = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
    <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
  </svg>
);

type Props = {
  all: Nation[];
  records: Records;
  title: string;
  onClose: () => void;
} & (
  | { multi?: false; selected?: string; onPick: (n: Nation) => void }
  | { multi: true; selectedIds: string[]; max: number; onToggle: (n: Nation) => void }
);

export function NationPicker(props: Props) {
  const { all, records, title, onClose } = props;
  const [q, setQ] = useState("");
  const [favs, setFavs] = useState<string[]>([]);
  const [onlyFav, setOnlyFav] = useState(false);
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [byPoints, setByPoints] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  useEffect(() => {
    try {
      const t = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
      if (Array.isArray(t)) setFavs(t.filter((x) => typeof x === "string"));
    } catch {
      /* ignore */
    }
  }, []);
  const toggleFav = (id: string) => {
    const t = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    setFavs(t);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(t));
    } catch {
      /* ignore */
    }
  };
  const dq = useDeferredValue(q);
  const [shown, setShown] = useState(80);
  const names = useMemo(() => new Map(all.map((n) => [n.id, norm(n.name)])), [all]);
  const list = useMemo(() => {
    const nq = norm(dq.trim());
    const fav = new Set(favs);
    const out = all.filter(
      (n) => (!onlyFav || fav.has(n.id)) && (!onlyCustom || n.custom) && ((names.get(n.id) ?? "").includes(nq) || n.short.toLowerCase().includes(nq)),
    );
    if (byPoints) out.sort((a, b) => strength(b) - strength(a));
    return out;
  }, [all, names, dq, favs, onlyFav, onlyCustom, byPoints]);
  useEffect(() => setShown(80), [dq, onlyFav, onlyCustom, byPoints]);
  const selIds = useMemo(() => new Set(props.multi ? props.selectedIds : []), [props.multi ? props.selectedIds : null]);
  const isSel = (id: string) => (props.multi ? selIds.has(id) : props.selected === id);

  return (
    <div className="sim-overlay fixed inset-0 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-label={title} className="sim-panel sim-root flex max-h-[88dvh] w-full max-w-lg flex-col gap-3 p-3 sm:p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="sim-text text-xl">{title}</span>
          <Button variant="sim" onClick={onClose} className="sim-box sim-text h-9 min-w-9 px-2 text-lg" aria-label="Close">
            {props.multi ? "Done" : <X size={18} />}
          </Button>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Button variant="sim" className={`sim-text h-8 rounded px-3 ${onlyCustom ? "sim-box" : "sim-tab-off"}`} onClick={() => setOnlyCustom((v) => !v)}>
            Custom
          </Button>
          <Button variant="sim" className="sim-text sim-tab-off h-8 rounded px-3" onClick={() => setByPoints((v) => !v)}>
            {byPoints ? "Points ↓" : "A–Z"}
          </Button>
          <span className="sim-text ml-auto opacity-70">
            {props.multi ? `${props.selectedIds.length}/${props.max} picked` : `${list.length} nations`}
          </span>
        </div>
        <div className="relative shrink-0">
        <input
          ref={search}
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search nations…"
          className="sim-select sim-text h-11 w-full shrink-0 pl-3 pr-12 text-base placeholder:opacity-60"
          aria-label="Search nations"
        />
        {q && <Button variant="sim" aria-label="Clear search" title="Clear search" className="absolute right-1 top-1 grid h-9 w-9 place-items-center text-muted-foreground" onClick={() => { setQ(""); search.current?.focus(); }}><X size={18} /></Button>}
        </div>
        <div className="flex gap-2">
          <Button variant="sim" className={`sim-text h-9 flex-1 rounded ${onlyFav ? "sim-tab-off" : "sim-box"}`} onClick={() => setOnlyFav(false)}>
            All nations
          </Button>
          <Button variant="sim"
            className={`sim-text flex h-9 flex-1 items-center justify-center gap-1 rounded ${onlyFav ? "sim-box" : "sim-tab-off"}`}
            onClick={() => setOnlyFav(true)}
          >
            <Star filled={false} /> Favorites
          </Button>
        </div>
        <div className="min-h-0 overflow-y-auto" onScroll={(e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight > el.scrollHeight - 600 && shown < list.length) setShown((v) => v + 80); }}>
          {list.slice(0, shown).map((n) => {
            const sel = isSel(n.id);
            const full = props.multi && !sel && props.selectedIds.length >= props.max;
            return (
              <div key={n.id} className={`sim-nation-row flex items-start gap-2 py-3 ${sel ? "sim-box" : ""}`}>
                <Button variant="sim"
                  disabled={full}
                  onClick={() => (props.multi ? props.onToggle(n) : props.onPick(n))}
                  className="flex min-w-0 flex-1 items-start gap-3 px-2 text-left disabled:opacity-40"
                  aria-label={`Choose ${n.name}`}
                >
                  <Flag src={flagSrc(n)} alt="" loading="lazy" className="mt-1 h-6 w-9 shrink-0 " />
                  <span className="min-w-0 flex-1">
                    <span className="sim-text block text-sm leading-tight [overflow-wrap:anywhere]">
                      {props.multi && (sel ? "✓ " : "")}
                      {n.name}
                      {n.custom && <span className="ml-2 text-[10px] opacity-70">CUSTOM</span>}
                    </span>
                    <span className="sim-text mt-1 block text-[10px] opacity-70">
                      {strength(n).toFixed(0)} {FIFA_POINTS[n.flag] && !n.custom ? `FIFA points · ${FIFA_DATE}` : "estimated points"}
                    </span>
                    <span className="mt-1.5 block">
                      <RecordLines record={records[n.id]} />
                    </span>
                  </span>
                </Button>
                <Button variant="sim"
                  className={`shrink-0 pr-2 ${favs.includes(n.id) ? "sim-favorite" : "sim-text opacity-60"}`}
                  onClick={() => toggleFav(n.id)}
                  aria-label={`${favs.includes(n.id) ? "Unfavorite" : "Favorite"} ${n.name}`}
                >
                  <Star filled={favs.includes(n.id)} />
                </Button>
              </div>
            );
          })}
          {list.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-6">
              <p className="sim-text text-center text-sm">{onlyFav ? "No matching favorites" : "No matching nations"}</p>
              <Button variant="sim" className="sim-box flex items-center gap-2 px-4 py-2 text-sm" onClick={() => { setQ(""); setOnlyFav(false); setOnlyCustom(false); search.current?.focus(); }}><RotateCcw size={16} /> Reset filters</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
