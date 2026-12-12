import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import './index.css'
import { queryClient } from './lib/queryClient'
import { LiveChatProvider } from './live/LiveChatContext'
import { LiveStationProvider } from './live/LiveStationContext'
import { PlayerProvider } from './player/PlayerContext'
import { applyClubTheme } from './theme'

// Pinta la paleta del club antes del primer render para evitar un parpadeo con
// los colores por defecto de index.css.
applyClubTheme()

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <PlayerProvider>
          <LiveStationProvider>
            <LiveChatProvider>
              <AuthProvider>
                <App />
              </AuthProvider>
            </LiveChatProvider>
          </LiveStationProvider>
        </PlayerProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
