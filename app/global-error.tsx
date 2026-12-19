"use client";

import { useEffect } from "react";

type GlobalError = Error & { digest?: string };

export default function GlobalErrorPage({ error, retry }: { error: GlobalError; retry: () => void }) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") console.error("Website root error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeContent: "center", gap: 12, padding: 24, color: "#202A24", fontFamily: "Arial, sans-serif" }}>
        <p style={{ margin: 0, color: "#16803C", fontWeight: 700 }}>AGRI-ONE</p>
        <h1 style={{ margin: 0 }}>The app could not load</h1>
        <p style={{ maxWidth: 520, margin: 0, lineHeight: 1.6 }}>Try again. If the problem continues, share the error reference with your developer.</p>
        {error.digest ? <code>Error reference: {error.digest}</code> : null}
        {process.env.NODE_ENV === "development" && error.message ? (
          <details>
            <summary>Developer details</summary>
            <pre style={{ maxWidth: 720, whiteSpace: "pre-wrap" }}>{error.message}</pre>
          </details>
        ) : null}
        <button type="button" onClick={retry} style={{ justifySelf: "start", border: 0, borderRadius: 8, padding: "10px 16px", background: "#16803C", color: "white", cursor: "pointer" }}>
          Try again
        </button>
      </body>
    </html>
  );
}
