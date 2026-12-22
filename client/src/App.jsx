import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { api, setToken } from "./api.js";
import Login from "./Login.jsx";
import InspectionList from "./InspectionList.jsx";
import InspectionPage from "./InspectionPage.jsx";
import { Assign, NewTemplate, Report } from "./Coordinator.jsx";
import Inspector from "./offline/Inspector.jsx";
import { db, isUnsynced } from "./offline/db.js";
import { sync } from "./offline/sync.js";

export default function App() {
  const [session, setSession] = useState(undefined);
  const [relogin, setRelogin] = useState(false);
  const [notice, setNotice] = useState("");
  const [syncedAt, setSyncedAt] = useState("");
  const user = session?.user;

  useEffect(() => {
    db.session.get("current").then((saved) => {
      setToken(saved?.token ?? null);
      setSession(saved ?? null);
    });
  }, []);

  const requestSync = useCallback(async () => {
    if (user?.role !== "INSPECTOR") return;
    try {
      await sync(user.id);
      setNotice("");
      setSyncedAt(new Date().toLocaleTimeString("ro-RO"));
    } catch (failure) {
      setNotice(failure.status === 401
        ? "Sesiunea a expirat. Datele locale se păstrează; conectați-vă din nou."
        : "Fără conexiune la server. Modificările rămân pe dispozitiv.");
    }
  }, [user]);

  useEffect(() => {
    requestSync();
    window.addEventListener("online", requestSync);
    const timer = setInterval(requestSync, 15000);
    return () => {
      window.removeEventListener("online", requestSync);
      clearInterval(timer);
    };
  }, [requestSync, session?.token]);

  async function login({ token, user: nextUser }) {
    const saved = { key: "current", token, user: nextUser };
    await db.session.put(saved);
    setToken(token);
    setRelogin(false);
    setSession(saved);
  }

  async function logout() {
    const records = await db.records.where({ userId: user.id }).toArray();
    if (records.some(isUnsynced) && !window.confirm("Există modificări netrimise care se vor pierde. Continuați?")) return;
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    await db.transaction("rw", db.records, db.session, async () => {
      await db.records.where({ userId: user.id }).delete();
      await db.session.clear();
    });
    setToken(null);
    setSession(null);
    setNotice("");
  }

  if (session === undefined) return <main><p role="status">Se încarcă…</p></main>;
  if (!user || relogin) return <main><Login onLogin={login} /></main>;
  return (
    <BrowserRouter>
      <header>
        <span>{user.email}</span>
        <button onClick={logout}>Deconectare</button>
      </header>
      <main>
        {notice && (
          <p role="alert">
            {notice} {notice.startsWith("Sesiunea") && <button onClick={() => setRelogin(true)}>Conectare</button>}
          </p>
        )}
        {user.role === "INSPECTOR" && (
          <p role="status">
            {syncedAt ? `Ultima sincronizare completă: ${syncedAt}` : "Datele nu au fost încă actualizate în această sesiune."}
          </p>
        )}
        {user.role === "INSPECTOR" ? <Inspector userId={user.id} requestSync={requestSync} /> : (
          <>
          <nav>
            <Link to="/">Inspecții</Link>
            <Link to="/assign">Asignare</Link>
            <Link to="/templates/new">Șablon nou</Link>
            <Link to="/report">Raport</Link>
          </nav>
          <Routes>
            <Route path="/" element={<InspectionList />} />
            <Route path="/assign" element={<Assign />} />
            <Route path="/templates/new" element={<NewTemplate />} />
            <Route path="/report" element={<Report />} />
            <Route path="/inspections/:id" element={<InspectionPage role={user.role} />} />
            <Route path="*" element={<p>Pagina nu există.</p>} />
          </Routes>
          </>
        )}
      </main>
    </BrowserRouter>
  );
}
