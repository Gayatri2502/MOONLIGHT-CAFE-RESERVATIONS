import { useEffect, useRef, useState } from 'react'
import { Mic, AudioLines } from 'lucide-react'
import { bookingApi } from './booking-api'
export type Draft = {date:string; time:string; party:number; name:string; phone:string; email:string; preference:string; notes:string}
export function Voice({ onDraft, onLookup, onCollect, onReview }: {onDraft:(data:Partial<Draft>)=>void; onLookup:(date:string)=>void; onCollect:()=>void; onReview:(args:{date:string;time:string;party:number;table_id:string},isCurrent:()=>boolean)=>Promise<object>}) {
  const [state,setState] = useState('Ready to talk')
  const [active,setActive] = useState(false)
  const [muted,setMuted] = useState(false)
  const [heard,setHeard] = useState('')
  const [said,setSaid] = useState('')
  const [handoff,setHandoff] = useState('')
  const peer = useRef<RTCPeerConnection | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const generation = useRef(0)
  const callbacks = useRef({onDraft,onLookup,onCollect,onReview})
  useEffect(()=>{ callbacks.current = {onDraft,onLookup,onCollect,onReview} },[onDraft,onLookup,onCollect,onReview])
  function release() {
    generation.current++
    stream.current?.getTracks().forEach(track=>track.stop())
    stream.current = null
    peer.current?.close()
    peer.current = null
  }
  useEffect(()=>release,[])
  function stop(message:string) { release(); setActive(false); setMuted(false); setState(message) }
  async function start() {
    const attempt = ++generation.current
    setActive(true); setState('Connecting…'); setHeard(''); setSaid('')
    try {
      const mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
      if (attempt !== generation.current) { mic.getTracks().forEach(t=>t.stop()); return }
      stream.current = mic
      const connection = new RTCPeerConnection()
      peer.current = connection
      connection.onconnectionstatechange = () => {
        if (attempt === generation.current && connection.connectionState === 'failed') stop('Voice disconnected. You can continue below.')
      }
      mic.getTracks().forEach(t=>connection.addTrack(t,mic))
      connection.ontrack = event => { if (audio.current) audio.current.srcObject = event.streams[0] || new MediaStream([event.track]) }
      const channel = connection.createDataChannel('oai-events')
      const send = (data:object) => { if (channel.readyState === 'open') channel.send(JSON.stringify(data)) }
      const calls = new Set<string>()
      channel.onopen = () => {
        setState('Listening')
        send({type:'response.create',response:{instructions:'Greet the guest immediately in a bright, friendly tone. Say “Hi! Welcome to Moonlight. I’m your AI host. When would you like to join us?” Then listen.'}})
      }
      channel.onclose = () => { if (attempt === generation.current) stop('Voice disconnected. You can continue below.') }
      channel.onmessage = async event => {
        if (attempt !== generation.current) return
        const e = JSON.parse(event.data)
        if (e.type === 'output_audio_buffer.started') setState('Speaking')
        if (e.type === 'output_audio_buffer.stopped' || e.type === 'output_audio_buffer.cleared') setState('Listening')
        if (e.type === 'conversation.item.input_audio_transcription.completed') setHeard(e.transcript)
        if (e.type === 'response.output_audio_transcript.done') setSaid(e.transcript)
        if (e.type === 'error') setState('Voice encountered a problem. The booking form is available.')
        if (e.type !== 'response.done') return
        let answered = false
        for (const call of e.response.output || []) {
          if (call.type !== 'function_call' || calls.has(call.call_id)) continue
          calls.add(call.call_id)
          let result: object
          try {
            const args = JSON.parse(call.arguments)
            if (call.name === 'collect_guest_details') {
              callbacks.current.onCollect()
              result = {opened:true}
            } else if (call.name === 'review_table') {
              result = await callbacks.current.onReview(args,()=>attempt === generation.current)
            } else if (call.name === 'update_booking') {
              callbacks.current.onDraft(args)
              result = {updated:true}
            } else if (call.name === 'check_availability') {
              result = await bookingApi('availability&date=' + encodeURIComponent(args.date))
              if (attempt === generation.current) callbacks.current.onLookup(args.date)
            } else if (call.name === 'request_staff') {
              if (attempt === generation.current) setHandoff(String(args.details || '').slice(0,1000))
              result = {pending:'Ask the guest to click Send to staff.'}
            } else result = {error:'Unknown operation'}
          } catch { result = {error:'Could not complete this lookup. Ask the guest to use the form.'} }
          send({type:'conversation.item.create',item:{type:'function_call_output',call_id:call.call_id,output:JSON.stringify(result)}})
          answered = true
        }
        if (answered) send({type:'response.create'})
      }
      const offer = await connection.createOffer()
      await connection.setLocalDescription(offer)
      const answer = await bookingApi<{sdp:string}>('voice',{sdp:offer.sdp})
      if (attempt !== generation.current) return
      await connection.setRemoteDescription({type:'answer',sdp:answer.sdp})
      window.setTimeout(()=>{if(attempt===generation.current && channel.readyState!=='open') stop('Voice timed out. You can continue below.')},15000)
    } catch (error) { if (attempt === generation.current) stop(error instanceof Error ? error.message + ' You can continue below.' : 'Voice is unavailable. Use the form below.') }
  }
  return <div className="booking-voice">
    <div className="voice-orb" data-live={active && !muted}><AudioLines aria-hidden /></div>
    <div><strong>Moonlight’s AI receptionist</strong><p role="status">{state}</p></div>
    <audio ref={audio} autoPlay />
    <div className="booking-actions">{active ? <>
      <button type="button" onClick={()=>{stream.current?.getAudioTracks().forEach(t=>{t.enabled=muted});setMuted(!muted)}}>{muted?'Unmute':'Mute'}</button>
      <button type="button" onClick={()=>stop('Conversation ended')}>End conversation</button>
    </> : <button type="button" onClick={start}><Mic size={16}/> Talk to AI</button>}</div>
    <details><summary>What can I say?</summary><ul>
      <li>“Do you have a table for four tomorrow at 7 pm?”</li>
      <li>“Actually, make that three guests. Is 7:30 available?”</li>
      <li>“We’d prefer a window table, and it’s a birthday.”</li>
    </ul><p>Speak normally, then choose a table and confirm on screen.</p></details>
    <details><summary>Languages to try</summary><p>English, Hindi, Spanish, French, German, Portuguese, Italian, Arabic, Mandarin, Japanese and Korean. Say which language you prefer. Availability and accuracy can vary.</p></details>
    {(heard || said) && <div className="booking-transcript" aria-live="polite">{heard && <p><strong>You</strong> {heard}</p>}{said && <p><strong>Moonlight</strong> {said}</p>}</div>}
    {handoff && <div><p>{handoff}</p><button type="button" onClick={async()=>{try {await bookingApi('handoff',{details:handoff});setHandoff('');setState('Request sent for staff review.')} catch(e){setState((e as Error).message)}}}>Send to staff</button></div>}
  </div>
}
