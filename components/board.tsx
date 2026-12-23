import { Suspense } from "react";
import { reports } from "@/lib/reports";
import { ItemBrowser } from "./items";

type BoardProps = { home?: boolean; initialLocation?: string };

async function Results(props: BoardProps) {
  return <ItemBrowser {...props} reports={await reports()} />;
}

export function Board(props: BoardProps) {
  return (
    <Suspense fallback={<p className="container browser-section" role="status">Loading campus reports…</p>}>
      <Results {...props} />
    </Suspense>
  );
}
