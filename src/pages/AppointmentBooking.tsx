import {FormEvent,useEffect,useRef,useState} from 'react'
import {ArrowLeft,CalendarCheck,Clock3,Mail,RefreshCw,ShieldCheck} from 'lucide-react'
import {Link,Navigate,useSearchParams} from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import {useAuth} from '../contexts/AuthContext'
import {supabase} from '../lib/supabase'
import SignOutButton from '../components/SignOutButton'

type Booking={id:string;starts_at:string;duration_minutes:number;status:string;reason:string|null}
type AppointmentResult={id:string;starts_at:string;status:string}

function localDateTimeValue(date:Date){
 const local=new Date(date.getTime()-date.getTimezoneOffset()*60_000)
 return local.toISOString().slice(0,16)
}

function statusCopy(status:string){
 if(status==='scheduled')return 'Waiting for clinic confirmation'
 if(status==='completed')return 'Check-up completed'
 return status.replace(/_/g,' ').replace(/^\w/,letter=>letter.toUpperCase())
}

async function sendAppointmentEmail(id:string){
 const {error}=await supabase.functions.invoke('send-appointment-email',{body:{appointment_id:id}})
 if(error)throw error
}

export default function AppointmentBooking(){
 const {user,role,loading:authLoading,roleLoading}=useAuth()
 const [searchParams]=useSearchParams()
 const [appointments,setAppointments]=useState<Booking[]>([])
 const [loadedUserId,setLoadedUserId]=useState<string|null>(null)
 const [startsAt,setStartsAt]=useState(()=>localDateTimeValue(new Date(Date.now()+24*60*60*1000)))
 const [reason,setReason]=useState('')
 const [loading,setLoading]=useState(false)
 const [busy,setBusy]=useState(false)
 const [resending,setResending]=useState<string|null>(null)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const appointmentLoadRequest=useRef(0)

 async function loadAppointments(){
  const requestId=++appointmentLoadRequest.current
  if(!user||role!=='patient'){
   setAppointments([])
   setLoadedUserId(null)
   setLoading(false)
   return
  }
  setLoading(true)
  setError('')
  try{
   const {data,error:loadError}=await supabase.from('appointments').select('id,starts_at,duration_minutes,status,reason').order('starts_at',{ascending:false}).limit(100)
   if(requestId!==appointmentLoadRequest.current)return
   if(loadError){setAppointments([]);setError(loadError.message)}
   else setAppointments(data||[])
   setLoadedUserId(user.id)
  }catch(loadError){
   if(requestId===appointmentLoadRequest.current){
    setAppointments([])
    setLoadedUserId(user.id)
    setError(loadError instanceof Error?loadError.message:'Unable to load your appointments.')
   }
  }finally{
   if(requestId===appointmentLoadRequest.current)setLoading(false)
  }
 }
 useEffect(()=>{
  void loadAppointments()
  return()=>{appointmentLoadRequest.current++}
 },[user?.id,role])

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!user)return
  setBusy(true)
  setError('')
  setNotice('')
  try{
   const start=new Date(startsAt)
   if(Number.isNaN(start.getTime())||start<=new Date()){
    setError('Choose a future date and time.')
    return
   }
   const {data,error:bookingError}=await supabase.rpc('book_patient_appointment',{
    p_starts_at:start.toISOString(),
    p_reason:reason.trim()||null,
    p_duration_minutes:30,
   })
   if(bookingError){
    setError(bookingError.message)
    return
   }
   const appointment=(Array.isArray(data)?data[0]:data) as AppointmentResult|undefined
   if(!appointment?.id){
    setError('The appointment request could not be verified. Please refresh and check your appointment list.')
    return
   }
   setStartsAt(localDateTimeValue(new Date(Date.now()+24*60*60*1000)))
   setReason('')
   let emailFailure=''
   try{
    await sendAppointmentEmail(appointment.id)
    setNotice('Request received. It is not confirmed yet; an email with the request details has been sent.')
   }catch(emailError){
    emailFailure=emailError instanceof Error?emailError.message:'Appointment email service is not configured yet.'
    setNotice('Request received and awaiting clinic confirmation, but the email could not be sent. You can retry from your appointment list.')
   }finally{
    await loadAppointments()
    if(emailFailure)setError(emailFailure)
   }
  }catch(bookingError){
   setError(bookingError instanceof Error?bookingError.message:'Unable to submit your appointment request. Refresh and check your appointment list before trying again.')
  }finally{
   setBusy(false)
  }
 }

 async function resendEmail(appointmentId:string){
  setResending(appointmentId)
  setError('')
  setNotice('')
  try{
   await sendAppointmentEmail(appointmentId)
   setNotice('Appointment status email sent.')
  }catch(emailError){
   setError(emailError instanceof Error?emailError.message:'Unable to send the appointment email.')
  }finally{
   setResending(null)
  }
 }

 const clinicWebsiteLink=<div className="booking-header-actions"><Link className="secondary-btn clinic-home-link" to="/"><ArrowLeft size={16}/><span>Back to clinic website</span></Link><SignOutButton className="secondary-btn compact signout-button"/></div>

 if(authLoading||roleLoading)return <div className="center-screen">Loading appointment booking…</div>

 if(!user)return <div className="appointment-page"><PageHeader eyebrow="APPOINTMENTS" title="Book a clinic visit" description="Create a patient account or sign in to request and track your appointments."/><div className="appointment-login glass"><CalendarCheck size={34}/><h2>Your appointment, in a few steps</h2><p>Create a patient account, verify your email if requested, then choose a suitable appointment time. Appointment updates are sent separately.</p><div className="hero-actions"><Link className="primary-btn" to="/create-account">Create patient account</Link><Link className="secondary-btn" to="/login">Sign in</Link></div></div></div>

 if(user.user_metadata?.registration_type==='owner')return <Navigate to="/owner-access" replace/>

 if(role!=='patient')return <div className="appointment-page"><PageHeader eyebrow="APPOINTMENTS" title="Patient booking" description="Appointment requests are available from patient accounts." action={clinicWebsiteLink}/><div className="appointment-login glass"><ShieldCheck size={34}/><h2>Patient account required</h2><p>Sign out of the clinic workspace and sign in with a patient account to request a visit.</p><Link className="primary-btn" to="/login">Go to sign in</Link></div></div>

 const visibleAppointments=loadedUserId===user.id?appointments:[]
 const appointmentsLoading=loading||loadedUserId!==user.id
 const staffRequestPending=searchParams.get('staffRequest')==='pending'&&user.user_metadata?.registration_type==='staff'
 return <div className="appointment-page">
  <PageHeader eyebrow="PATIENT APPOINTMENTS" title="Request an appointment" description="Choose a time that works for you. Your request remains unconfirmed until the clinic approves it." action={clinicWebsiteLink}/>
  {staffRequestPending&&<div className="notice" role="status">Your staff-access request is pending administrator review. You can return to this appointment page while you wait. <Link to="/staff-access?show=1">View request status</Link></div>}
  {notice&&<div className="notice" role="status"><Mail size={17}/>{notice}</div>}
  {error&&<div className="error-box appointment-error" role="alert">{error}</div>}
  <div className="booking-grid">
   <div className="panel glass booking-form-panel">
    <div className="panel-head"><div><h3>Appointment request</h3><p>Appointments are 30 minutes. The clinic will contact you about availability.</p></div><CalendarCheck size={21}/></div>
    <form className="form-stack" onSubmit={submit}>
     <label>Preferred date and time<input type="datetime-local" required min={localDateTimeValue(new Date(Date.now()+60*60*1000))} value={startsAt} onChange={event=>setStartsAt(event.target.value)}/></label>
     <label>What would you like help with? <span className="muted">(optional)</span><textarea rows={3} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} placeholder="Brief note for the clinic"/></label>
     <button className="primary-btn full" disabled={busy}>{busy?'Submitting request…':'Request appointment'}</button>
    </form>
    <p className="booking-privacy"><ShieldCheck size={15}/> Requests are not confirmed until the clinic approves them.</p>
   </div>
   <div className="panel glass booking-list">
    <div className="panel-head"><div><h3>Your appointment requests</h3><p>Latest booking and confirmation updates</p></div><button className="icon-btn" aria-label="Refresh appointments" disabled={loading} onClick={()=>void loadAppointments()}><RefreshCw size={17}/></button></div>
    {appointmentsLoading?<div className="empty-state">Loading your appointments…</div>:visibleAppointments.length===0?<div className="empty-state"><CalendarCheck size={26}/><b>No appointment requests yet</b><span>Your requests and their latest status will appear here.</span></div>:visibleAppointments.map(appointment=><div className="booking-row" key={appointment.id}><div className="activity-icon">{appointment.status==='completed'?<CalendarCheck size={17}/>:<Clock3 size={17}/>}</div><div className="booking-info"><b>{new Date(appointment.starts_at).toLocaleString('en-PK',{dateStyle:'medium',timeStyle:'short'})}</b><span>{statusCopy(appointment.status)} · {appointment.duration_minutes} min</span>{appointment.reason&&<small>{appointment.reason}</small>}</div><button className="secondary-btn compact" disabled={resending===appointment.id} onClick={()=>void resendEmail(appointment.id)}>{resending===appointment.id?'Sending…':'Email update'}</button></div>)}
   </div>
  </div>
  <p className="booking-privacy"><ShieldCheck size={15}/> {user.user_metadata?.registration_type==='staff'?<>Clinic staff? <Link to="/staff-access?show=1">View staff request status</Link>.</>:<>Clinic staff? <Link to="/staff-access">Request staff access</Link>.</>} An administrator must approve it first. Clinic owner? <Link to="/owner-access">Check owner access</Link>.</p>
 </div>
}
