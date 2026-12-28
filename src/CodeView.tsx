import { useState } from "react";

/** Shows a model's source as plain text, so a reviewer can read it without running it. */
export function CodeView({ src }: { src: string }) {
  const [code, setCode] = useState("");
  const load = async () => {
    const response = await fetch(src).catch(() => null);
    setCode(response?.ok ? await response.text() : "The code could not load.");
  };
  return (
    <details onToggle={(e) => { if (e.currentTarget.open && !code) load(); }}>
      <summary>Read the code</summary>
      <pre className="code" tabIndex={0}>{code || "Loading…"}</pre>
    </details>
  );
}
