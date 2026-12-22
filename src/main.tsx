import '@fontsource-variable/fredoka'
import { createRoot } from 'react-dom/client'
import { engine } from './audio/engine'
import { aloneIn } from './model'
import { getState, subscribe } from './store'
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

createRoot(document.getElementById('root')!).render(<App />)
