import { useEffect, useState } from "react";

export default function App() {
  const [status, setStatus] = useState("Se verifică serverul…");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setStatus("Serverul și baza de date funcționează.");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setStatus("Serverul nu răspunde. Pornește-l și reîncarcă pagina.");
      });
    return () => controller.abort();
  }, []);

  return (
    <main style={{ maxWidth: "40rem", margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui" }}>
      <h1>Inspecții de teren</h1>
      <p role="status">{status}</p>
    </main>
  );
}
