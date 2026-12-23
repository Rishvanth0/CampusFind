"use client";

import Link from "next/link";
import { ArrowRight, Compass, MapPin } from "lucide-react";
import { useState } from "react";
import { places } from "@/lib/items";

export function CampusMap({ counts }: { counts: Record<string, number> }) {
  const [selected, setSelected] = useState(0);
  const place = places[selected];
  const count = counts[place.name] ?? 0;
  return (
    <div className="map-layout">
      <div className="map-board" role="group" aria-label="Fictional campus schematic">
        <span className="map-compass"><Compass size={21} /> N</span>
        <span className="map-lawn map-lawn-one" aria-hidden="true" />
        <span className="map-lawn map-lawn-two" aria-hidden="true" />
        <span className="map-walk map-walk-one" aria-hidden="true" />
        <span className="map-walk map-walk-two" aria-hidden="true" />
        <span className="map-walk map-walk-three" aria-hidden="true" />
        {places.map(({ name, x, y }, index) => (
          <div key={name} className="map-site" style={{ left: `${x}%`, top: `${y}%` }}>
            <button type="button" className="map-pin" aria-label={name} aria-pressed={selected === index} onClick={() => setSelected(index)}><MapPin size={20} /></button>
            <span aria-hidden="true">{name}</span>
          </div>
        ))}
      </div>
      <div className="map-panel">
        <label className="form-field">Campus location<select value={selected} onChange={(event) => setSelected(Number(event.target.value))}>{places.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}</select></label>
        <div aria-live="polite">
          <p className="eyebrow">{place.area}</p><h2>{place.name}</h2><p>{place.note}</p>
          <p>{count === 0 ? "No reports at this location yet." : count + (count === 1 ? " report here" : " reports here")}</p>
          <Link href={`/explore?location=${encodeURIComponent(place.name)}`} className="text-link">Browse items here <ArrowRight size={17} /></Link>
        </div>
      </div>
    </div>
  );
}
