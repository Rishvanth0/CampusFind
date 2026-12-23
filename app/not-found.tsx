import Link from "next/link";

export default function NotFound() {
  return <main id="content" className="container inner-page"><div className="empty-state"><h1>Page unavailable</h1><Link href="/" className="button button-primary">Back to home</Link></div></main>;
}
