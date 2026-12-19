import { useState } from 'react'

const stops = [
  ['home', 'Plan your day', 'Check unanswered inquiries, upcoming tours and overdue tasks.'],
  ['leads', 'Follow up', 'Open Elena Morales. Draft a reply or leave a note. Only mark replied after you contact her.'],
  ['tours', 'Record a visit', 'Log a tour outcome to record spaces shown and objections. You can create a quote later.'],
  ['leads', 'Prepare a quote', 'Open Marcus Holloway, create a multi-tier quote and save a draft. Export a PDF to share it.'],
  ['pipeline', 'Review the pipeline', 'Check which deals need attention. Refresh to reset this sample workspace.'],
]

export function Walkthrough({ navigate }: { navigate: (tab: string) => void }) {
  const [index, setIndex] = useState(-1)
  function go(i: number) {
    setIndex(i)
    navigate(stops[i][0])
  }
  if (index < 0) return <button onClick={() => go(0)}>Start walkthrough</button>
  const [, heading, description] = stops[index]
  return <aside className="crm-guide" aria-label="Guided demo">
    <div aria-live="polite"><strong>{index+1} of {stops.length} · {heading}</strong><p>{description}</p></div>
    <div style={{display:'flex',gap:8}}>
      <button onClick={() => setIndex(-1)}>Close guide</button>
      {index > 0 && <button onClick={() => go(index-1)}>Back</button>}
      <button onClick={() => index === stops.length-1 ? setIndex(-1) : go(index+1)}>{index === stops.length-1 ? 'Finish' : 'Next'}</button>
    </div>
  </aside>
}
