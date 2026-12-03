import { MousePointer2, X } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import type { FloorTable, TableFloor as FloorComponent } from './components/ui/table-floor'
import type { ComponentProps } from 'react'
import { Voice } from './Voice'
import type { Draft } from './Voice'
import { bookingApi } from './booking-api'

const times = ['6:00 pm', '6:30 pm', '7:00 pm', '7:30 pm', '8:00 pm', '8:30 pm']
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
type Selection = { tableIds:string[]; party:number; time:string }
type Availability = {booked:Record<string,string[]>;timezone:string}
export function Booking({tables,Floor}:{tables:FloorTable[];Floor:ComponentType<ComponentProps<typeof FloorComponent>>}) {
  const [sheet,setSheet] = useState(false)
  const reviewVersion = useRef(0)
  const [aiSelection,setAiSelection] = useState<Selection | null>(null)
  function clearReview() {
    reviewVersion.current++
    setAiSelection(null)
    setSelection(null)
  }
  const [aiFields,setAiFields] = useState<(keyof Draft)[]>([])
  const pulse = useRef<number | undefined>(undefined)
  useEffect(()=>()=>window.clearTimeout(pulse.current),[])
  function collect() { setSheet(true) }
  useEffect(()=>{
    if (!sheet) return
    const close = (e:KeyboardEvent) => { if (e.key==='Escape') setSheet(false) }
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[sheet])
  function pointer(key:keyof Draft) {
    return aiFields.includes(key) && <span className="ai-field-pointer" aria-hidden="true"><MousePointer2 size={13}/> AI</span>
  }
  const [draft,setDraft] = useState<Draft>({date:today(),time:'',party:4,name:'',phone:'',email:'',preference:'',notes:''})
  const [inventory,setInventory] = useState<{date:string;data:Availability}>()
  const [selection,setSelection] = useState<Selection | null>(null)
  const [receipt,setReceipt] = useState<(Selection & {id:string;date:string}) | null>(null)
  const [error,setError] = useState('')
  const [loadError,setLoadError] = useState('')
  const [whatsappConsent,setWhatsappConsent] = useState(false)
  const [saving,setSaving] = useState(false)
  const request = useRef({signature:'',id:''})
  const date = draft.date
  useEffect(()=>{
    let alive = true
    let pending = false
    async function refresh() {
      if (!date || pending) return
      pending = true
      try {
        const data = await bookingApi<Availability>('availability&date='+encodeURIComponent(date))
        if (alive) { setInventory({date,data});setLoadError('') }
      } catch(e) { if(alive) setLoadError((e as Error).message) }
      finally { pending = false }
    }
    void refresh()
    const timer = window.setInterval(refresh,3000)
    return ()=>{alive=false;window.clearInterval(timer)}
  },[date])
  function patch(values:Partial<Draft>,fromVoice=false) {
    const next:Partial<Draft> = {}
    for (const key of ['name','phone','email','notes','preference'] as const) if(typeof values[key]==='string') next[key]=values[key]
    if (typeof values.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(values.date)) next.date=values.date
    if (values.time && times.includes(values.time)) next.time=values.time
    if (values.party && Number.isInteger(values.party) && values.party>=1 && values.party<=6) next.party=values.party
    if (('date' in next && next.date !== draft.date) || ('time' in next && next.time !== draft.time) || ('party' in next && next.party !== draft.party)) clearReview()
    if (fromVoice && Object.keys(next).length) {
      const keys = Object.keys(next) as (keyof Draft)[]
      if (keys.some(key=>['name','phone','email','notes','preference'].includes(key))) collect()
      setAiFields(keys)
      window.clearTimeout(pulse.current)
      pulse.current=window.setTimeout(()=>setAiFields([]),4500)
    }
    setDraft(current=>({...current,...next}))
  }
  async function reviewWithAI(args: {date:string;time:string;party:number;table_id:string}, isCurrent:()=>boolean) {
    const version = ++reviewVersion.current
    const {date,time,party,table_id} = args
    const table = tables.find(t=>t.id===table_id)
    if (!table || !times.includes(time) || !Number.isInteger(party) || party < 1 || party > 6) {
      return {error:'Choose a valid table, time and guest count first.'}
    }
    const data = await bookingApi<Availability>('availability&date='+encodeURIComponent(date))
    if (!isCurrent() || version !== reviewVersion.current) return {error:'The guest changed their selection. Confirm their latest preference.'}
    const unavailable = data.booked[time] ?? []
    const partner = tables.find(t=>t.id===table.joinWith)
    const tableIds = [table.id]
    if (party > table.seats && partner && !unavailable.includes(partner.id) && party <= table.seats + partner.seats) {
      tableIds.push(partner.id)
    }
    if (unavailable.includes(table.id) || (party > table.seats && tableIds.length===1)) {
      return {error:'This table is unavailable or cannot fit this party. Offer another option.', booked:data.booked}
    }
    const value = {tableIds,party,time}
    setDraft(current=>({...current,date,time,party}))
    setInventory({date,data})
    setLoadError('')
    setError('')
    setSelection(value)
    setAiSelection(value)
    setSheet(true)
    return {reviewReady:true, date, ...value, next:'Ask the guest to click Confirm reservation.'}
  }
  async function confirm() {
    if (!selection || saving) return
    const payload = {...draft,...selection,confirmed:true,whatsappConsent}
    const signature = JSON.stringify(payload)
    if (request.current.signature!==signature) request.current={signature,id:crypto.randomUUID()}
    setSaving(true);setError('')
    try { setReceipt(await bookingApi('reserve',{...payload,id:request.current.id}));clearReview();setSheet(false) }
    catch(e){setError((e as Error).message)}
    finally{setSaving(false)}
  }
  const current = inventory?.date===date && !loadError ? inventory.data : undefined
  const conflict = selection?.tableIds.some(id=>current?.booked[selection.time]?.includes(id))
  return <section className="moonlight-reserve" id="reserve">
    <div className="moonlight-reserve-copy">
      <p className="moonlight-kicker">RESERVATIONS</p>
      <h2>Your table<br/><span>awaits.</span></h2>
      <p>Tell our AI receptionist what you have in mind, or choose your table and book below.</p>
      <Voice onDraft={values=>patch(values,true)} onLookup={date=>patch({date},true)} onCollect={collect} onReview={reviewWithAI}/>
      <div className="booking-fields">
        <label>Date{pointer("date")}<input aria-label="Date" type="date" min={today()} value={date} onChange={e=>{setDraft(d=>({...d,date:e.target.value}));clearReview()}}/></label>
        <label>Guests{pointer("party")}<select value={draft.party} onChange={e=>patch({party:Number(e.target.value)})}>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label>
      </div>
      {receipt && <div className="moonlight-confirmation" role="status"><strong>Reservation confirmed</strong><span>{receipt.date} · {receipt.time} · {receipt.party} guests · Table {receipt.tableIds.map(id=>id.slice(1)).join(' + ')}</span><small>Booking ID {receipt.id}</small><button type="button" onClick={()=>setReceipt(null)}>Make another reservation</button></div>}
    </div>
    <div className="moonlight-floor">
      {current ? <Suspense fallback={<p>Loading floor plan…</p>}><Floor key={date} tables={tables} times={times} booked={current.booked} theme="dark" className="reservation-floor-card" maxParty={6}
        aiTime={aiFields.includes("time")} selectedTime={draft.time} partySize={draft.party} aiSelection={aiSelection} onManualChange={clearReview} onConfirm={value=>{setError('');setSelection(value); if (window.matchMedia('(max-width: 620px)').matches) setSheet(true)}}/></Suspense> : <p role="status">{loadError || 'Checking table availability…'}</p>}
      {current && <p className="moonlight-floor-note">Restaurant time · {current.timezone}. Each sitting lasts 90 minutes.</p>}
      <form className={`booking-fields guest-details${sheet ? ' guest-details-open' : ''}`} aria-label="Guest details" onSubmit={e=>{e.preventDefault();void confirm()}}>
        <h3>Guest details <button type="button" className="guest-details-close" aria-label="Close guest details" onClick={()=>setSheet(false)}><X size={18}/></button></h3>
        <p className="booking-wide guest-ai-status" role="status">{aiSelection ? 'Moonlight AI selected your table. Review the details and confirm.' : aiFields.length ? 'Moonlight AI updated your draft' : 'Review or edit your booking details'}</p>
        {([['name','Name','text'],['phone','Phone','tel'],['email','Email (optional)','email'],['preference','Seating preference (optional)','text']] as const).map(([id,label,type])=>
          <label key={id}>{label}{pointer(id)}<input required={id==='name'||id==='phone'} type={type} value={draft[id]} onChange={e=>patch({[id]:e.target.value})}/></label>)}
        <label className="booking-wide"><span><input className="booking-checkbox" type="checkbox" checked={whatsappConsent} onChange={e=>setWhatsappConsent(e.target.checked)}/> Send my confirmation on WhatsApp if available (use a phone number with country code)</span></label>
        <label className="booking-wide">Food preferences, occasion or dietary requests{pointer("notes")}<textarea maxLength={1000} value={draft.notes} onChange={e=>patch({notes:e.target.value})}/></label>
        {selection && <p className="booking-wide" role="status">{date} · {selection.time} · {selection.party} guests · Table {selection.tableIds.map(id=>id.slice(1)).join(' + ')}</p>}
        {(error || conflict) && <p role="alert" className="booking-wide">{conflict ? 'That table is no longer available. Choose another table or time.' : error}</p>}
        <button className="booking-wide" disabled={!current||!selection||saving||!!conflict}>{saving?'Saving…':'Confirm reservation'}</button>
      </form>
    </div>
  </section>
}
type StaffData = {role:string;bookings:{id:string;starts:string;party:number;cancelled:boolean;tables:string[];customer:Record<string,string>}[];requests:{id:number;details:string}[];facts:object}
export function Staff() {
  const [token,setToken]=useState('')
  const [access,setAccess]=useState('')
  const [data,setData]=useState<StaffData>()
  const [facts,setFacts]=useState('')
  const [error,setError]=useState('')
  async function load(key:string,body?:object) {
    try { const result=await bookingApi<StaffData>('staff',body,key);setData(result);setError('');return result }
    catch(e){setError((e as Error).message)}
  }
  useEffect(()=>{
    if(!access) return
    const timer=window.setInterval(()=>void load(access),3000)
    return ()=>window.clearInterval(timer)
  },[access])
  return <section className="moonlight-visit booking-staff"><h1>Reservations desk</h1>
    {!data ? <form className="booking-fields" onSubmit={async e=>{e.preventDefault();const result=await load(token);if(result){setAccess(token);setFacts(JSON.stringify(result.facts,null,2));setToken('')}}}><label>Staff access token<input type="password" required value={token} onChange={e=>setToken(e.target.value)}/></label><button>Sign in</button></form> :
    <><button onClick={()=>{setAccess('');setData(undefined)}}>Sign out</button>
      <h2>Reservations</h2><p>{data.bookings.filter(b=>!b.cancelled && new Date(b.starts)>new Date()).length} upcoming bookings</p>
      {data.bookings.map(b=><article key={b.id}><strong>{b.customer.name} · {b.party} guests</strong><p>{new Date(b.starts).toLocaleString()} · {b.cancelled?'Cancelled':b.tables.join(' + ')} · {b.customer.phone}</p><p>{b.customer.email} {b.customer.preference} {b.customer.notes}</p>{!b.cancelled && <button onClick={()=>{if(window.confirm('Cancel this reservation?'))void load(access,{cancel:b.id})}}>Cancel reservation</button>}</article>)}
      <h2>Staff requests</h2>{data.requests.map(r=><article key={r.id}>{r.details}</article>)}
      {data.role==='owner' && <form className="booking-fields" onSubmit={e=>{e.preventDefault();try{const parsed=JSON.parse(facts);if(!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error();void load(access,{facts:parsed})}catch{setError('Enter an object containing approved restaurant facts.')}}}><label className="booking-wide">Approved restaurant facts for the AI<textarea value={facts} onChange={e=>setFacts(e.target.value)}/></label><button>Save restaurant facts</button></form>}
    </>}{error && <p role="alert">{error}</p>}
  </section>
}
