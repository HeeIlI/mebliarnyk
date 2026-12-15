import './app.css';

/**
 * Editor shell placeholder. Issue C-2 replaces this with toolbar, 2D/3D split and panels.
 */
export function App() {
  return (
    <main className="app">
      <h1>Меблярник</h1>
      <p>Планувальник квартири: 2D-план → меблі → 3D → кошторис.</p>
      <p className="app__meta">build {__APP_VERSION__}</p>
    </main>
  );
}
