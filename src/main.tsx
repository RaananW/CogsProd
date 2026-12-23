import '@fontsource-variable/fredoka'
import { createRoot } from 'react-dom/client'
import { engine } from './audio/engine'
import { forgetSamplesExcept } from './audio/samples'
import { aloneIn } from './model'
import { getState, samplesInUse, subscribe } from './store'
import './styles.css'
import { App } from './ui/App'

let synced = getState().project
engine.sync(synced)
subscribe(() => {
  const { project, open, onlyThis } = getState()
  engine.listenTo(onlyThis ? aloneIn(open) : null)
  if (project === synced) return
  synced = project
  engine.sync(project)
})

// Sound files of instruments that were removed in an earlier visit are of no use to anyone.
const needed = samplesInUse()
if (needed) void forgetSamplesExcept(needed).catch((error) => console.warn('Could not tidy up the sound files', error))

createRoot(document.getElementById('root')!).render(<App />)
