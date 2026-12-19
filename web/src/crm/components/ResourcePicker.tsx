import { useState } from 'react'
import { getApiAuthHeaders } from '../helpers'
import type { InventoryUnit } from '../types'

type Resource = { id:string, name:string, capacity:number|null, kind:string }
type Props = { workspaceId:string, provider:string, inventory:InventoryUnit[], add:(unit:InventoryUnit)=>void, locationId?:string }
const types = ['Private Office','Dedicated Desk','Hot Desk','Meeting Room','Event Space','Virtual Office']
const statuses = ['Available','Occupied','Reserved','Maintenance']

export function ResourcePicker({workspaceId, provider, inventory, locationId, add}:Props) {
  const [scope,setScope] = useState('')
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [rows,setRows] = useState<Resource[]>([])
  const [selected,setSelected] = useState('')
  const resource = rows.find(item => item.id === selected)
  const id = [workspaceId,provider,scope,selected].map(encodeURIComponent).join(':')
  const exists = inventory.some(i => i.id === id)
  async function preview() {
    setBusy(true)
    setRows([])
    setSelected('')
    setMessage('')
    try {
      const res = await fetch('/api/sync',{method:'POST',headers:await getApiAuthHeaders(),
        body:JSON.stringify({workspaceId,provider,scope,action:'preview-resources'})})
      const data = await res.json()
      if (!res.ok) return setMessage(data.message || 'Access could not be verified.')
      setRows(data.resources)
      setMessage(provider === 'kisi' ? 'Verified place access for ' + data.place : data.resources.length + ' resources found. Review rates and availability before adding a space.')
    } catch { setMessage('Unable to reach the service.') }
    finally { setBusy(false) }
  }
  return <section style={{display:'grid',gap:10,marginTop:16}}>
    {provider==='officernd' && <label className="crm-field">Organization slug
      <input className="crm-input" disabled={busy} value={scope} onChange={e=>{setScope(e.target.value);setRows([]);setSelected('');setMessage('')}} />
    </label>}
    <button className="button" disabled={busy || (provider==='officernd' && !scope)} onClick={preview}>
      {provider==='kisi' ? 'Verify place access' : 'Preview resources'}
    </button>
    <div role="status">{message}</div>
    {rows.length>0 && <label className="crm-field">Resource
      <select className="crm-select" value={selected} onChange={e=>setSelected(e.target.value)}>
        <option value="">Choose a resource</option>
        {rows.map(row=><option key={row.id} value={row.id}>{row.name} · {row.kind}</option>)}
      </select>
    </label>}
    {resource && (exists ? <p>Already in Spaces.</p> :
      <form key={id} style={{display:'grid',gap:8}} onSubmit={e=>{
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const monthlyPrice = Number(data.get('price'))
        if (!Number.isSafeInteger(Math.round(monthlyPrice*100))) return setMessage('Review the monthly rate.')
        add({id,locationId,name:resource.name,type:data.get('type') as InventoryUnit['type'],
          capacity:Number(data.get('capacity')),status:data.get('status') as InventoryUnit['status'],monthlyPrice})
      }}>
        <label className="crm-field">Type<select required className="crm-select" name="type"><option value="">Choose type</option>{types.map(t=><option key={t}>{t}</option>)}</select></label>
        <label className="crm-field">Status<select required className="crm-select" name="status"><option value="">Confirm availability</option>{statuses.map(t=><option key={t}>{t}</option>)}</select></label>
        <label className="crm-field">Capacity<input required className="crm-input" name="capacity" type="number" min="1" max="2147483647" defaultValue={resource.capacity ?? ''}/></label>
        <label className="crm-field">Monthly rate ($)<input required className="crm-input" name="price" type="number" min="0" step="0.01"/></label>
        <button className="button primary">Add to Spaces</button>
      </form>)}
  </section>
}
