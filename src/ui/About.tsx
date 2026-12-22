import type { ReactNode } from 'react'
import { AUTHOR, CATALOGS, CODE, TOOLS, type Credit } from '../credits'
import { soundInfo } from '../model'
import { Dialog } from './Dialog'

const Link = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>

const list = new Intl.ListFormat('en')

function CreditItem({ credit, what }: { credit: Credit; what: string }) {
  return (
    <li>
      <strong><Link to={credit.url}>{credit.name}</Link></strong> by {credit.by}
      <span>{what}</span>
      <small>Licence: <Link to={credit.licenseUrl}>{credit.license}</Link></small>
    </li>
  )
}

/** Who made this, and whose work is in it. */
export function About({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="About CogsProd" onClose={onClose}>
      <div className="about">
        <p>A music machine where everything is a cog. Made by <Link to={AUTHOR.url}>{AUTHOR.name}</Link>. <Link to={CODE}>See the code on GitHub</Link>.</p>
        <h3>Recorded instruments</h3>
        <ul>
          {CATALOGS.map((c) => <CreditItem key={c.name} credit={c} what={list.format(c.sounds.map((id) => soundInfo(id).label))} />)}
        </ul>
        <p>The recordings were shortened and adjusted for CogsProd. All other sounds are made by the app itself.</p>
        <h3>Built with</h3>
        <ul>
          {TOOLS.map((c) => <CreditItem key={c.name} credit={c} what={c.use} />)}
        </ul>
      </div>
    </Dialog>
  )
}
