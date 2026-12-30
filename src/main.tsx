import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { StoreProvider } from './lib/store.tsx'
import { QualityProvider } from './lib/qualityStore.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <QualityProvider>
        <App />
      </QualityProvider>
    </StoreProvider>
  </StrictMode>,
)
