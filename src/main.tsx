import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router";
import { useEffect } from "react";
import { useApi, type Me } from "./api.ts";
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
  useEffect(() => { scrollTo(0, 0); }, [pathname]); // braces matter: scrollTo returns a promise in new browsers
  return (
    <>
      <header>
        <nav aria-label="Main">
          <Link className="name" to="/">{CHANNEL_NAME}</Link>
          <div>
            {me.data?.user?.admin && <Link to="/review">Review</Link>}
            <Link to="/create">Create</Link>
            <Link to="/contribute">Contribute</Link>
          </div>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/m/:slug" element={<ModelPage />} />
          <Route path="/create" element={<Create me={me.data} error={me.error} reload={me.reload} />} />
          <Route path="/contribute" element={<Contribute me={me.data} error={me.error} reload={me.reload} />} />
          <Route path="/review" element={<Review me={me.data} />} />
          <Route path="/credits" element={<Credits />} />
          <Route path="*" element={<section className="wrap space stack"><h1>This page does not exist</h1><Link className="button" to="/">See all models</Link></section>} />
        </Routes>
      </main>
      <footer>
        <p><Link to="/credits">Credits and licences</Link>{REPO_URL && <> · <a href={REPO_URL}>Source code</a></>}</p>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
