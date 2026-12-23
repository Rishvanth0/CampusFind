"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronDown, MapPin, Package, Search, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { categories, filterItems, formatDate, type CampusItem, type Status } from "@/lib/items";
import { ReportControls } from "./report-controls";
import { ChatPreview } from "./chat-preview";

export function ItemImage({ item }: { item: CampusItem }) {
  const [failed, setFailed] = useState("");
  return item.image && item.image !== failed ? (
    <Image unoptimized onError={() => setFailed(item.image ?? "")} src={item.image} alt={item.alt ?? item.title} fill sizes="(max-width: 560px) 100vw, (max-width: 850px) 50vw, 40vw" />
  ) : <div className="no-photo"><Package size={38} strokeWidth={1.3} /><span>{item.hasPhoto ? "Photo unavailable" : "No photo added"}</span></div>;
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={`status-pill status-${status.toLowerCase()}`}><span />{status}</span>;
}

const availability = { open: "Open", claimed: "Awaiting pickup", recovered: "Returned" };

function ClaimLink({ item, card = false }: { item: CampusItem; card?: boolean }) {
  if (item.claimState === "pending") {
    return <Link className={card ? "text-link" : "button button-secondary"} href="/activity?view=claims">Claim submitted</Link>;
  }
  if (item.claimState !== "eligible") return null;
  return <Link className={card ? "text-link" : "button button-primary"} href={`/explore/${item.id}/claim`}>
    Claim this item <ArrowRight size={17} />
  </Link>;
}

export function ItemGrid({ items }: { items: CampusItem[] }) {
  const reduced = useReducedMotion();
  return (
    <div className="item-grid">
      {items.map((item) => (
        <motion.article key={item.id} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="item-card">
          <Link href={`/explore/${item.id}`} className="card-link">
            <div className="card-image"><ItemImage item={item} /><StatusPill status={item.status} /></div>
            <div className="card-body">
              <p className="card-category">{item.category}{item.availability !== "open" && " · " + availability[item.availability]}</p>
              <h3>{item.title}</h3>
              <p className="card-meta"><MapPin size={15} />{item.location}<span aria-hidden="true">·</span>{formatDate(item.date)}</p>
              <span className="card-arrow" aria-hidden="true"><ArrowUpRight size={19} /></span>
            </div>
          </Link>
          {(item.claimState === "eligible" || item.claimState === "pending") &&
            <div className="card-claim"><ClaimLink item={item} card /></div>}
        </motion.article>
      ))}
    </div>
  );
}

export function ItemBrowser({ reports, home = false, initialLocation = "" }: { reports: CampusItem[]; home?: boolean; initialLocation?: string }) {
  const [query, setQuery] = useState(initialLocation);
  const [category, setCategory] = useState("All categories");
  const [status, setStatus] = useState<"All items" | Status>("All items");
  const filtered = filterItems(
    initialLocation && query === initialLocation ? reports.filter(item => item.location === initialLocation) : reports,
    query, category, status,
  );

  function reset() {
    setQuery("");
    setCategory("All categories");
    setStatus("All items");
  }

  return (
    <section className={`container browser-section ${home ? "home-browser" : "inner-browser"}`} aria-labelledby="browse-heading">
      <div className="section-heading">
        <div>
          {home && <p className="eyebrow"><span /> THE CAMPUS BOARD</p>}
          {home ? <h2 id="browse-heading">Recently reported</h2> : <h1 id="browse-heading">Explore items</h1>}
          <p>Browse lost and found items reported around campus.</p>
        </div>
        {home && <Link href="/explore" className="text-link section-link">Explore all items <ArrowRight size={17} /></Link>}
      </div>
      <div className="filter-bar">
        <div role="group" aria-label="Filter by report status" className="status-tabs">
          {(["All items", "Lost", "Found"] as const).map((tab) => <button key={tab} type="button" aria-pressed={status === tab} onClick={() => setStatus(tab)}>{tab}</button>)}
        </div>
        <div className="filter-fields">
          <div className="search-field">
            <Search size={18} aria-hidden="true" />
            <input aria-label="Search items" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search items..." />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={16} /></button>}
          </div>
          <label className="category-field">
            <span className="sr-only">Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {["All categories", ...categories].map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </label>
        </div>
      </div>
      <p className="sr-only" role="status">{filtered.length} matching {filtered.length === 1 ? "item" : "items"}</p>
      {!reports.length ? (
        <div className="empty-state"><Package size={26} /><h2>No reports yet</h2><p>Publish the first lost or found item on campus.</p><Link className="button button-primary" href="/report">Report an item</Link></div>
      ) : filtered.length ? <ItemGrid items={filtered} /> : (
        <div className="empty-state"><Search size={26} /><h2>No matching items</h2><p>Try a different keyword or clear your filters.</p><button className="button button-secondary" type="button" onClick={reset}>Clear filters</button></div>
      )}
    </section>
  );
}

export function ItemDetail({ item, manager, submitted, updated, cleanup }: {
  item?: CampusItem; manager?: string; submitted: boolean; updated: boolean; cleanup: boolean;
}) {
  return (
    <main id="content" className="container inner-page">
      <Link href="/explore" className="text-link back-link"><ArrowRight size={17} /> Back to explore</Link>
      {submitted && item?.claimState === "pending" && (
        <p className="notice" role="status">Claim submitted successfully. Track its status in My Activity.</p>
      )}
      {updated && <p className="notice" role="status">Report updated.</p>}
      {cleanup && <p className="form-error" role="alert">The old photo could not be removed from storage.</p>}
      {item ? (
        <article className="item-detail">
          <div className="detail-image"><ItemImage item={item} /></div>
          <div className="detail-copy">
            <StatusPill status={item.status} />
            <p className="eyebrow">{item.category}</p>
            <h1>{item.title}</h1>
            <p className="detail-description">{item.description}</p>
            <p className="detail-meta"><MapPin size={18} />{item.location}</p>
            <p className="detail-meta"><CalendarDays size={18} />{formatDate(item.date)}</p>
            <p className="detail-meta">Status · {availability[item.availability]}</p>
            {item.status === "Found" && <div className="report-actions">
              {item.claimState === "own" ? <Link className="text-link" href="/activity?view=received">Review claims received</Link>
                : item.claimState === "unavailable" ? <Link className="text-link" href="/activity?view=claims">View my claims</Link>
                : <ClaimLink item={item} />}
            </div>}
            <ChatPreview key={item.id} title={item.title} />
            {manager && <ReportControls account={manager} id={item.id} version={item.updatedAt} />}
          </div>
        </article>
      ) : <div className="empty-state"><Package size={28} /><h1>Item unavailable</h1><p>This report may have been deleted or the link may be incorrect.</p></div>}
    </main>
  );
}
