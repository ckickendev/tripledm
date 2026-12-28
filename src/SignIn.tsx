import { useState, type FormEvent } from "react";
import { api, messageOf, type Me } from "./api.ts";

export function SignIn({ me, reload, title, next }: { me: Me; reload: () => void; title: string; next: "/contribute" | "/create" }) {
  const [error, setError] = useState("");
  const failed = new URLSearchParams(location.search).get("signin") === "failed";
  const dev = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await api("/auth/dev", { json: { name: new FormData(e.currentTarget).get("name") } });
      reload();
    } catch (err) { setError(messageOf(err)); }
  };
  return (
    <div className="panel stack" id="sign-in">
      <h2>{title}</h2>
      <p>We store your GitHub number and name, so your work is credited to you. Playing and guessing needs no sign-in.</p>
      {failed && <p className="error" role="alert">GitHub sign-in did not finish. Try again.</p>}
      {me.github && <a className="button" href={`/api/auth/github?next=${next}`}>Sign in with GitHub</a>}
      {!me.github && !me.dev && <p><strong>Sign-in is not open yet.</strong></p>}
      {me.dev && (
        <form className="field" onSubmit={dev}>
          <label htmlFor="dev-name">Test name</label>
          <small>Only on this computer. The name admin can also review.</small>
          <div className="row"><input id="dev-name" name="name" autoComplete="username" required /><button className="button">Sign in</button></div>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
