import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigationType } from "react-router";
import { api, useApi, type Me } from "./api.ts";
import { CHANNEL_NAME, REPO_URL } from "./config.ts";
import { Contribute } from "./pages/Contribute.tsx";
import { Create } from "./pages/Create.tsx";
import { Credits } from "./pages/Credits.tsx";
import { Home } from "./pages/Home.tsx";
import { ModelPage } from "./pages/ModelPage.tsx";
import { Review } from "./pages/Review.tsx";
import "./style.css";

function App() {
  const me = useApi<Me>("/me");
  const { pathname } = useLocation();
  const back = useNavigationType() === "POP";
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!back) scrollTo(0, 0); // on Back, the browser returns to the old place
    main.current?.focus({ preventScroll: true });
  }, [pathname]);
  const signOut = async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); me.reload(); };
  const user = me.data?.user;

  return (
    <>
      <a className="skip" href="#main">Skip to the content</a>
      <header>
        <nav aria-label="Main">
          <Link className="name" to="/"><img src="/icon.svg" width="28" height="28" alt="" />{CHANNEL_NAME}</Link>
          <div>
            {user?.admin && <NavLink to="/review">Review</NavLink>}
            <NavLink to="/create">Create</NavLink>
            <NavLink to="/contribute">Contribute</NavLink>
          </div>
        </nav>
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/m/:slug" element={<ModelPage />} />
          <Route path="/create" element={<Create me={me.data} error={me.error} reload={me.reload} />} />
          <Route path="/contribute" element={<Contribute me={me.data} error={me.error} reload={me.reload} />} />
          <Route path="/review" element={<Review me={me.data} />} />
          <Route path="/credits" element={<Credits />} />
          <Route path="*" element={<section className="wrap space stack center"><title>Not found | TRIPLEDM</title><h1>This page does not exist</h1><p>The link may be old or have a typing mistake.</p><Link className="button" to="/">See all questions</Link></section>} />
        </Routes>
      </main>
      <footer>
        <p><strong>{CHANNEL_NAME}</strong><Link to="/credits">Credits and licences</Link>{REPO_URL && <a href={REPO_URL}>Source code</a>}</p>
        {user && <p>Signed in as {user.name}<button type="button" onClick={signOut}>Sign out</button></p>}
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
