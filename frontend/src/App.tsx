import { useState } from 'react';
import { Backdrop } from './components/visual/Backdrop';
import { CursorFX } from './components/visual/CursorFX';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';

export function App() {
  const [view, setView] = useState<'landing' | 'app'>('landing');

  return (
    <div className="relative min-h-screen">
      <Backdrop />
      <CursorFX />
      <div className="relative z-10">
        {view === 'app' ? (
          <DashboardPage onBackToLanding={() => setView('landing')} />
        ) : (
          <LandingPage onStartAnalysing={() => setView('app')} />
        )}
      </div>
    </div>
  );
}

export default App;
