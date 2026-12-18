import {useEffect,useState} from 'react'
import {Check,RefreshCw,ShieldCheck,X} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import PageHeader from '../components/PageHeader'
import {supabase} from '../lib/supabase'
import {StaffAccessRole,staffAccessRoles,staffRoleLabel} from '../lib/staffAccess'

type AccessRequest={
 id:string
 email:string
 full_name:string|null
 phone:string|null
 requested_role:StaffAccessRole
 message:string|null
 status:'pending'|'approved'|'rejected'
 review_note:string|null
 created_at:string
}

export default function StaffAccessReview(){
 const {role}=useAuth()
 const [requests,setRequests]=useState<AccessRequest[]>([])
 const [selectedRoles,setSelectedRoles]=useState<Record<string,StaffAccessRole>>({})
 const [loading,setLoading]=useState(true)
 const [busyId,setBusyId]=useState<string|null>(null)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')

 async function loadRequests(){
  setLoading(true)
  setError('')
  try{
   const {data,error:loadError}=await supabase.from('staff_access_requests')
    .select('id,email,full_name,phone,requested_role,message,status,review_note,created_at')
    .order('created_at',{ascending:false})
    .limit(200)
   if(loadError){
    setRequests([])
    setError(loadError.message)
   }else{
    const rows=(data||[]) as AccessRequest[]
    setRequests(rows)
    setSelectedRoles(previous=>Object.fromEntries(rows.map(row=>[
     row.id,previous[row.id]||row.requested_role,
    ])))
   }
  }catch(loadError){
   setRequests([])
   setError(loadError instanceof Error?loadError.message:'Unable to load staff-access requests.')
  }finally{
   setLoading(false)
  }
 }

 useEffect(()=>{if(role==='clinic_admin'||role==='super_admin')void loadRequests()},[role])

 async function review(request:AccessRequest,approved:boolean){
  setBusyId(request.id)
  setError('')
  setNotice('')
  try{
   const {error:reviewError}=await supabase.rpc('review_staff_access_request',{
    p_request_id:request.id,
    p_approved:approved,
    p_role:approved?(selectedRoles[request.id]||request.requested_role):null,
    p_review_note:null,
   })
   if(reviewError)setError(reviewError.message)
   else{
    setNotice(approved
     ? `${request.email} was approved as ${staffRoleLabel(selectedRoles[request.id]||request.requested_role)}.`
     : `${request.email}'s request was rejected.`)
    await loadRequests()
   }
  }catch(reviewError){
   setError(reviewError instanceof Error?reviewError.message:'Unable to review this staff-access request.')
  }finally{
   setBusyId(null)
  }
 }

 if(role!=='clinic_admin'&&role!=='super_admin')return <div className="appointment-page"><PageHeader eyebrow="STAFF ACCESS" title="Administrator access required" description="Only clinic administrators can review staff requests."/></div>

 const pendingCount=requests.filter(request=>request.status==='pending').length
 return <>
  <PageHeader eyebrow="CLINIC MANAGEMENT" title="Staff access requests" description={`${pendingCount} request${pendingCount===1?'':'s'} awaiting review.`} action={<button className="secondary-btn compact" onClick={()=>void loadRequests()} disabled={loading}><RefreshCw size={15}/> Refresh</button>}/>
  {error&&<div className="error-box" role="alert">{error}</div>}
  {notice&&<div className="notice" role="status">{notice}</div>}
  <div className="panel glass table-panel">
   {loading?<div className="empty-state">Loading staff requests…</div>:requests.length===0?<div className="empty-state"><ShieldCheck size={28}/><b>No staff requests</b><span>New requests will appear here for administrator review.</span></div>:<div className="staff-request-list">
    {requests.map(request=><article className="staff-request-row" key={request.id}>
     <div className="staff-request-content">
      <div className="staff-request-heading"><div><b>{request.full_name||request.email}</b><span>{request.email}{request.phone?` · ${request.phone}`:''}</span></div><span className={`tag staff-request-status status-${request.status}`}>{request.status}</span></div>
      <p>Requested role: <strong>{staffRoleLabel(request.requested_role)}</strong></p>
      {request.message&&<p className="staff-request-message">{request.message}</p>}
      <small>Submitted {new Date(request.created_at).toLocaleString()}</small>
     </div>
     {request.status==='pending'&&<div className="staff-request-actions">
      <label>Grant role<select aria-label={`Role to grant to ${request.email}`} value={selectedRoles[request.id]||request.requested_role} onChange={event=>setSelectedRoles(previous=>({...previous,[request.id]:event.target.value as StaffAccessRole}))}>{staffAccessRoles.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <div className="row-actions">
       <button className="primary-btn compact" disabled={busyId===request.id} onClick={()=>void review(request,true)}><Check size={14}/>{busyId===request.id?'Saving…':'Approve'}</button>
       <button className="secondary-btn compact" disabled={busyId===request.id} onClick={()=>void review(request,false)}><X size={14}/>Reject</button>
      </div>
     </div>}
    </article>)}
   </div>}
  </div>
 </>
}
