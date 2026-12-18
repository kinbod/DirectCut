// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import ReactDOM from 'react-dom/client'
import './styles/theme.css'
import './styles/studio-alias.css'
import './studio/styles/index.css'
import './shell/shell.css'
import { detectInitialLanguage } from './i18n'
import { StudioI18nProvider } from './i18nStudio'
import { App } from './App'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <StudioI18nProvider lang={detectInitialLanguage()}>
      <App />
    </StudioI18nProvider>
  </React.StrictMode>
)
