import { useState } from "react";
import { api } from "./api.js";

export default function Login({ onLogin }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget));
      onLogin(await api("/auth/login", { method: "POST", body }));
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>Inspecții de teren</h1>
      <label>E-mail <input name="email" type="email" autoComplete="username" required /></label>
      <label>Parolă <input name="password" type="password" autoComplete="current-password" minLength="8" required /></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? "Se conectează…" : "Conectare"}</button>
    </form>
  );
}
