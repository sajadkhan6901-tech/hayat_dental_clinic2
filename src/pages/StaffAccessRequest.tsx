import {FormEvent,useEffect,useState} from 'react'
import {ArrowRight,ShieldCheck} from 'lucide-react'
import {Link,useNavigate,useSearchParams} from 'react-router-dom'
import {useAuth} from '../contexts/AuthContext'
import ClinicBrand from '../components/ClinicBrand'
import PageHeader from '../components/PageHeader'
import {supabase} from '../lib/supabase'
import {staffAccessRoles,StaffAccessRole,staffRoleLabel} from '../lib/staffAccess'

type AccessRequest={id:string;requested_role:StaffAccessRole;status:'pending'|'approved'|'rejected';review_note:string|null;created_at:string}

export default function StaffAccessRequest(){
 const {user,role,loading:authLoading,roleLoading,roleError,signOut}=useAuth()
 const [request,setRequest]=useState<AccessRequest|null>(null)
 const [requestedRole,setRequestedRole]=useState<StaffAccessRole>('dentist')
 const [message,setMessage]=useState('')
 const [loading,setLoading]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const navigate=useNavigate()
 const [searchParams]=useSearchParams()
 const showPendingStatus=searchParams.get('show')==='1'

 async function loadRequest(){
  if(!user)return
  setLoading(true)
  setError('')
  try{
   const {data,error:loadError}=await supabase.from('staff_access_requests')
    .select('id,requested_role,status,review_note,created_at')
    .eq('user_id',user.id)
    .order('created_at',{ascending:false})
    .limit(1)
    .maybeSingle()
   if(loadError)setError(loadError.message)
   else setRequest(data as AccessRequest|null)
  }catch(loadError){
   setError(loadError instanceof Error?loadError.message:'Unable to load your staff-access request.')
  }finally{
   setLoading(false)
  }
 }

 useEffect(()=>{if(user&&role==='patient')void loadRequest()},[user,role])
 useEffect(()=>{
  if(request?.status==='pending'&&!showPendingStatus)navigate('/appointment?staffRequest=pending',{replace:true})
 },[request?.status,showPendingStatus,navigate])

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  setBusy(true)
  setError('')
  setNotice('')
  try{
   const {error:requestError}=await supabase.rpc('request_staff_access',{
    p_requested_role:requestedRole,
    p_message:message.trim()||null,
   })
   if(requestError)setError(requestError.message)
   else{
    setMessage('')
    setNotice('Your request was sent. A clinic administrator must approve it before staff access is granted.')
    await loadRequest()
   }
  }catch(requestError){
   setError(requestError instanceof Error?requestError.message:'Unable to submit your staff-access request.')
  }finally{
   setBusy(false)
  }
 }

 async function signOutForRoleRefresh(){
  setError('')
  try{
   await signOut()
   navigate('/login',{replace:true})
  }catch(signOutError){
   setError(signOutError instanceof Error?signOutError.message:'Unable to sign out. Please try again.')
  }
 }

 if(authLoading||roleLoading)return <div className="center-screen">Loading staff access…</div>
 if(!user)return <div className="auth-page">
  <div className="auth-card glass">
   <ClinicBrand/>
   <div className="eyebrow">STAFF ACCESS</div>
   <h2>Sign in to request access</h2>
   <p className="muted">Create a patient account or sign in first. Staff privileges are only granted after an administrator approves a request.</p>
   {error&&<div className="error-box" role="alert">{error}</div>}
   <div className="hero-actions"><Link className="primary-btn" to="/login">Sign in <ArrowRight size={17}/></Link><Link className="secondary-btn" to="/create-account">Create account</Link></div>
  </div>
 </div>
 if(roleError)return <div className="appointment-page"><PageHeader eyebrow="STAFF ACCESS" title="Unable to check access" description="Your staff-access status could not be checked."/><div className="error-box" role="alert">{roleError}</div></div>
 if(role!=='patient')return <div className="appointment-page">
  <PageHeader eyebrow="STAFF ACCESS" title="You already have clinic access" description="Your current account role does not need a staff-access request."/>
  <Link className="primary-btn" to="/app">Open clinic workspace <ArrowRight size={17}/></Link>
 </div>

 return <div className="appointment-page">
  <PageHeader eyebrow="STAFF ACCESS" title="Request staff access" description="Patient accounts can request a clinic role. An administrator reviews each request before permissions change."/>
  {notice&&<div className="notice" role="status">{notice}</div>}
  {error&&<div className="error-box appointment-error" role="alert">{error}</div>}
  <div className="panel glass staff-access-panel">
   <div className="panel-head"><div><h3>Staff access request</h3><p>Signed in as {user.email}</p></div><ShieldCheck size={21}/></div>
   {loading?<div className="empty-state">Loading your request…</div>:request?.status==='pending'?<div className="empty-state"><ShieldCheck size={28}/><b>Request pending</b><span>Your request for {staffRoleLabel(request.requested_role)} is waiting for administrator review.</span></div>:request?.status==='approved'?<div className="empty-state"><ShieldCheck size={28}/><b>Request approved</b><span>Sign out and back in to refresh your new clinic permissions.</span><button className="primary-btn" onClick={()=>void signOutForRoleRefresh()}>Sign out and sign in</button></div>:<>
    {request?.status==='rejected'&&<div className="notice" role="status">Your previous request was declined{request.review_note?`: ${request.review_note}`:'.'} You can submit a new request if needed.</div>}
    <form className="form-stack" onSubmit={submit}>
     <label>Requested role<select required value={requestedRole} onChange={event=>setRequestedRole(event.target.value as StaffAccessRole)}>{staffAccessRoles.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
     <label>Message to the administrator <span className="muted">(optional)</span><textarea rows={4} maxLength={500} value={message} onChange={event=>setMessage(event.target.value)} placeholder="Tell the clinic why you need this role"/></label>
     <button className="primary-btn full" disabled={busy}>{busy?'Sending request…':'Submit for approval'} <ArrowRight size={17}/></button>
    </form>
   </>}
  </div>
  <p className="booking-privacy"><ShieldCheck size={15}/> Submitting a request does not grant staff permissions.</p>
  <Link className="back-link" to="/appointment">Back to appointments</Link>
 </div>
}
