import pg from 'pg'

const db = new pg.Pool({connectionString:process.env.DATABASE_URL,max:1})
try {
  for (let i=0;i<20;i++) {
    const {rows:[job]} = await db.query(`
      with job as (
        select q.booking_id,q.channel from confirmation_queue q join reservations r on r.id=q.booking_id
        where not r.cancelled and q.sent_at is null and q.attempts<5 and q.next_attempt<=now()
        order by q.next_attempt for update of q skip locked limit 1
      )
      update confirmation_queue q set attempts=q.attempts+1,
        next_attempt=now()+interval '2 minutes' * power(2,q.attempts)
      from job,reservations r where (q.booking_id,q.channel)=(job.booking_id,job.channel) and r.id=q.booking_id
      returning q.*,r.customer,r.party,r.starts`)
    if (!job) break
    try {
      const date = new Date(job.starts).toLocaleString('en-IN',{timeZone:process.env.RESTAURANT_TIMEZONE || 'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})
      const summary = `Moonlight reservation for ${job.party} on ${date}. Booking ID: ${job.booking_id}`
      const email = job.channel==='email'
      const url = email ? 'https://api.resend.com/emails' : `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_ID}/messages`
      const body = email ? {from:process.env.BOOKING_FROM_EMAIL,to:[job.customer.email],subject:'Your Moonlight reservation',text:summary} :
        {messaging_product:'whatsapp',to:job.customer.phone.slice(1),type:'template',template:{name:process.env.WHATSAPP_TEMPLATE,
          language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE||'en'},components:[{type:'body',parameters:[{type:'text',text:summary}]}]}}
      const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',
        Authorization:'Bearer '+(email?process.env.RESEND_API_KEY:process.env.WHATSAPP_TOKEN),
        ...(email?{'Idempotency-Key':'moonlight/'+job.booking_id}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(18000)})
      if (!response.ok) throw Error('provider_status_'+response.status)
      await db.query('update confirmation_queue set sent_at=now() where booking_id=$1 and channel=$2',[job.booking_id,job.channel])
    } catch (error) { console.error(JSON.stringify({event:'confirmation_failed',channel:job.channel,attempt:job.attempts,error:error.message})) }
  }
} finally { await db.end() }
