import { useState } from 'react'
import { ImageScrubberPanel } from './components/ImageScrubberPanel'
import { TextScrubberPanel } from './components/TextScrubberPanel'
import { TrustHeader, type ActiveTab } from './components/TrustHeader'
import { TrustDossierModal, TrustLimitationsFooter } from './components/TrustLimitationsFooter'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('text')
  const [dossierOpen, setDossierOpen] = useState(false)

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <TrustHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenDossier={() => setDossierOpen(true)}
      />

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col border-x border-rule bg-paper-elevated">
        <div
          id={activeTab === 'text' ? 'panel-text' : 'panel-image'}
          role="tabpanel"
          aria-labelledby={activeTab === 'text' ? 'tab-text' : 'tab-image'}
          className="flex flex-1 flex-col"
        >
          {activeTab === 'text' ? <TextScrubberPanel /> : <ImageScrubberPanel />}
        </div>
      </main>

      <TrustLimitationsFooter onOpenDossier={() => setDossierOpen(true)} />
      <TrustDossierModal open={dossierOpen} onClose={() => setDossierOpen(false)} />
    </div>
  )
}

export default App
