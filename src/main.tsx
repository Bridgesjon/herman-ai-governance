import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { StoreProvider } from './lib/store.tsx'
import { GrcProvider } from './lib/grcStore'
import { QualityProvider } from './lib/qualityStore.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <QualityProvider>
        <GrcProvider>
          <App />
        </GrcProvider>
      </QualityProvider>
    </StoreProvider>
  </StrictMode>,
)
