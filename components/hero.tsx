"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Plus, Search } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

export function Hero({ label = "YOUR CAMPUS LOST & FOUND", faculty = false }: { label?: string; faculty?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <section className="container hero">
      <motion.div className="hero-copy" initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
        <p className="eyebrow"><span /> {label}</p>
        {faculty ? <>
          <h1>Faculty <em>dashboard</em></h1>
          <p className="hero-description">Review ownership evidence, decide campus claims and confirm item returns.</p>
        </> : <>
          <h1>Lost something?<br /><em>Let&apos;s bring it back.</em></h1>
          <p className="hero-description">From misplaced keys to forgotten backpacks, find what you&apos;ve lost and return what you&apos;ve found.</p>
        </>}
        <div className="hero-actions">
          {faculty && <Link href="/activity?view=campus" className="button button-primary">Review campus claims <ArrowRight size={18} /></Link>}
          <Link href="/report?type=lost" className={faculty ? "button button-secondary" : "button button-primary"}><Search size={19} /> Report Lost <ArrowRight className="action-arrow" size={18} /></Link>
          <Link href="/report?type=found" className="button button-secondary"><Plus size={20} /> Report Found</Link>
        </div>
      </motion.div>
      <figure className="hero-figure">
        <Image src="/images/campus-essentials.webp" alt="Orange canvas backpack, green notebook, earbuds and keys in afternoon sunlight" fill preload sizes="(max-width: 850px) 100vw, 48vw" />
      </figure>
    </section>
  );
}
