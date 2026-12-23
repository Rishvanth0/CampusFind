"use client";

export default function PageError({ reset }: { reset: () => void }) {
  return <main id="content" className="container inner-page">
    <div className="empty-state" role="alert">
      <h1>Couldn’t load this page</h1>
      <p>Check your connection and try again.</p>
      <button type="button" className="button button-secondary" onClick={reset}>Try again</button>
    </div>
  </main>;
}
