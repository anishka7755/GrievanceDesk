import { useEffect, useState } from 'react';

export function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(setHealth)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '40rem' }}>
      <h1>Grievance Desk</h1>
      <p>Server bootstrap ready. Full UI arrives in M8.</p>
      {error && <p role="alert">Health check failed: {error}</p>}
      {health && (
        <pre data-testid="health-status">{JSON.stringify(health, null, 2)}</pre>
      )}
    </main>
  );
}
