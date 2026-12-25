import { useEffect, useRef } from "react";

/**
 * Opens a model over the whole screen, so the 3D view cannot trap page scrolling.
 * The sandbox has no allow-same-origin: a model cannot reach our cookies or API.
 */
export function ModelViewer({ title, src, onClose }: { title: string; src: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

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
        <span>{title}</span>
        <button type="button" onClick={() => history.back()}>Close</button>
      </div>
      <div className="frame">
        <p>Loading the model…</p>
        <iframe title={title} src={src} sandbox="allow-scripts" />
      </div>
    </dialog>
  );
}
