import { Link, useLocation } from "@tanstack/react-router";
import { Flag, LayoutList, Search, Settings2, Trophy, Volleyball } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playSound, unlockAudio } from "@/lib/sim-audio";

export function GlassDock({ onMenu, onSearch }: { onMenu?: () => void; onSearch?: () => void }) {
  const location = useLocation();
  const click = () => { unlockAudio(); playSound("click"); };
  return <nav className="sim-dock-wrap" aria-label="Game navigation">
    <div className="sim-dock">
      <Link to="/" onClick={click} className="sim-dock-item" data-active={location.pathname === "/"} aria-current={location.pathname === "/" ? "page" : undefined}><Volleyball /><span>Matches</span></Link>
      <Link to="/tournament" onClick={click} className="sim-dock-item" data-active={location.pathname === "/tournament"} aria-current={location.pathname === "/tournament" ? "page" : undefined}><Trophy /><span>Cup</span></Link>
      <Link to="/league" onClick={click} className="sim-dock-item" data-active={location.pathname === "/league"} aria-current={location.pathname === "/league" ? "page" : undefined}><LayoutList /><span>Leagues</span></Link>
      {onMenu ? <Button variant="sim" onClick={onMenu} className="sim-dock-item" aria-label="Menu"><Settings2 /><span>Menu</span></Button> : <Link to="/" hash="menu" onClick={click} className="sim-dock-item"><Flag /><span>Menu</span></Link>}
    </div>
    {onSearch ? <Button variant="sim" onClick={onSearch} className="sim-dock-search" aria-label="Search nations" title="Search nations"><Search /></Button> : <Link to="/" hash="search" onClick={click} className="sim-dock-search" aria-label="Search nations" title="Search nations"><Search /></Link>}
  </nav>;
}