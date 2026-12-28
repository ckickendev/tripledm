import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";

/**
 * Opens a model over the whole screen, so the 3D view cannot trap page scrolling.
 * The sandbox has no allow-same-origin: a model cannot reach our cookies or API.
 */
export function ModelViewer({ title, src, hint, onClose }: { title: string; src: string; hint?: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [ready, setReady] = useState(false);
  const [showHint, setShowHint] = useState(true);

  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    document.body.classList.add("locked");
    // One history entry, so the phone's Back button closes the model.
    if (!history.state?.model) history.pushState({ ...history.state, model: true }, "");
    const back = () => close.current();
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      document.body.classList.remove("locked");
    };
  }, []);

  return (
    <dialog ref={dialog} aria-label={title} onCancel={(e) => { e.preventDefault(); history.back(); }}>
      <div className="dialogbar">
        <strong>{title}</strong>
        <button type="button" onClick={() => history.back()}><Icon name="cross" />Close</button>
      </div>
      {hint && showHint && (
        <div className="hint">
          <p><b>Test it.</b> {hint}</p>
          <button type="button" onClick={() => setShowHint(false)}>Hide</button>
        </div>
      )}
      <div className="frame">
        {!ready && <p role="status"><span className="spin"><Icon name="cube" /></span>Loading the 3D model</p>}
        <iframe title={title} src={src} sandbox="allow-scripts" onLoad={() => setReady(true)} />
      </div>
    </dialog>
  );
}
