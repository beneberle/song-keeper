import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './ui/App.tsx'

// Dev only: `/?fixtures` replaces the local songbook with the test songs in src/dev/fixtures.ts.
// The import sits behind import.meta.env.DEV, so production builds leave it out.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('fixtures')) {
  const { seedFixtures } = await import('./dev/seed.ts')
  const n = await seedFixtures(localStorage)
  history.replaceState(null, '', location.pathname + location.hash)
  console.info(`Loaded ${n} fixture songs into localStorage.`)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
