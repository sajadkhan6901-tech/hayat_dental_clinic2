import {useState} from 'react'
import {Link,Navigate,useNavigate} from 'react-router-dom'
import {LogOut,ShieldCheck} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import ClinicBrand from '../components/ClinicBrand'
import PageHeader from '../components/PageHeader'
import {supabase} from '../lib/supabase'
import {functionErrorMessage} from '../lib/functionErrors'

export default function OwnerAccessPending(){
 const {user,role,loading,roleLoading,refreshRole,signOut}=useAuth()
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const navigate=useNavigate()
 if(loading||user&&roleLoading)return <div className="center-screen">Checking owner access…</div>
 if(!user)return <Navigate to="/login" replace/>
 if(role&&role!=='patient'&&role!=='inventory_manager')return <Navigate to="/app" replace/>
 const ownerUserId=user.id

 async function activateOwner(){
  setBusy(true)
  setError('')
  try{
   const {error:activationError}=await supabase.functions.invoke('bootstrap-owner',{body:{}})
   if(activationError)throw activationError
   await refreshRole(ownerUserId)
   navigate('/app',{replace:true})
  }catch(activationError){
   setError(await functionErrorMessage(activationError,'Owner access could not be activated. Verify the owner email and contact the clinic administrator.'))
  }finally{
   setBusy(false)
  }
 }

 return <div className="appointment-page">
  <PageHeader eyebrow="OWNER ACCOUNT" title="Owner access is not active yet" description="Your account is safe, but clinic records stay protected until owner access is verified."/>
  <div className="appointment-login glass">
   <ClinicBrand/>
   <ShieldCheck size={34}/>
   <h2>Waiting for secure owner activation</h2>
   <p>Owner access is only available to the verified email configured by the clinic. The server will activate it only when no administrator has been set up yet.</p>
   {error&&<div className="error-box" role="alert">{error}</div>}
   <div className="hero-actions">
    <button className="primary-btn" disabled={busy} onClick={()=>void activateOwner()}><ShieldCheck size={16}/>{busy?'Checking owner access…':'Activate owner access'}</button>
    <Link className="secondary-btn" to="/">Back to clinic website</Link>
    <button className="primary-btn" onClick={()=>void signOut().catch(signOutError=>setError(signOutError instanceof Error?signOutError.message:'Unable to sign out.'))}><LogOut size={16}/> Sign out</button>
   </div>
  </div>
 </div>
}
