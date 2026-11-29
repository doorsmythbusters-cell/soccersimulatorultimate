import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { LayoutList, Search, Settings2, Trophy, Volleyball } from "lucide-react";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { playSound, unlockAudio } from "@/lib/sim-audio";
import { dockPosition, dockSelection } from "@/lib/dock-gesture";

export function GlassDock({ onMenu, onSearch }: { onMenu?: () => void; onSearch?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const active = location.pathname === "/tournament" ? 1 : location.pathname === "/league" ? 2 : 0;
  const [position, setPosition] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean; position: number } | null>(null);
  const suppressClick = useRef(false);
  const click = () => { unlockAudio(); playSound("click"); };
  const openTab = (index: number) => {
    click();
    if (index === 3 && onMenu) { onMenu(); return; }
    if (index === 1) { void navigate({ to: "/tournament" }); return; }
    if (index === 2) { void navigate({ to: "/league" }); return; }
    void navigate({ to: "/", hash: index === 3 ? "menu" : "" });
  };
  const getPosition = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return dockPosition(event.clientX, bounds.left + 5, bounds.width - 10);
  };
  const endGesture = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    setPosition(null);
    if (current.moved) {
      suppressClick.current = true;
      if (!cancelled) openTab(dockSelection(current.position));
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const highlighted = dockSelection(position ?? active);
  return <nav className="sim-dock-wrap" aria-label="Game navigation">
    <div className="sim-dock" data-gliding={position !== null} style={{ "--dock-position": position ?? active } as CSSProperties}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick.current = false;
        const next = getPosition(event);
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, position: next };
        setPosition(next);
      }}
      onPointerMove={(event) => {
        const current = gesture.current;
        if (!current || current.id !== event.pointerId) return;
        current.position = getPosition(event);
        if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 6) {
          current.moved = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        setPosition(current.position);
      }}
      onPointerUp={(event) => endGesture(event)}
      onPointerCancel={(event) => endGesture(event, true)}
      onLostPointerCapture={(event) => endGesture(event, true)}
      onClickCapture={(event) => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}>
      <span className="sim-dock-lens" aria-hidden="true" />
      <Link to="/" onClick={click} className="sim-dock-item" data-active={highlighted === 0} aria-current={active === 0 ? "page" : undefined}><Volleyball /><span>Matches</span></Link>
      <Link to="/tournament" onClick={click} className="sim-dock-item" data-active={highlighted === 1} aria-current={active === 1 ? "page" : undefined}><Trophy /><span>Cup</span></Link>
      <Link to="/league" onClick={click} className="sim-dock-item" data-active={highlighted === 2} aria-current={active === 2 ? "page" : undefined}><LayoutList /><span>Leagues</span></Link>
      {onMenu ? <Button variant="sim" onClick={onMenu} className="sim-dock-item" data-active={highlighted === 3} aria-label="Menu"><Settings2 /><span>Menu</span></Button> : <Link to="/" hash="menu" onClick={click} className="sim-dock-item" data-active={highlighted === 3}><Settings2 /><span>Menu</span></Link>}
    </div>
    {onSearch ? <Button variant="sim" onClick={onSearch} className="sim-dock-search" aria-label="Search nations" title="Search nations"><Search /></Button> : <Link to="/" hash="search" onClick={click} className="sim-dock-search" aria-label="Search nations" title="Search nations"><Search /></Link>}
  </nav>;
}