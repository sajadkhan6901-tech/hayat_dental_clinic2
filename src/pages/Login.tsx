import {FormEvent,useEffect,useState} from 'react'
import {ArrowRight,Eye,EyeOff,ShieldCheck} from 'lucide-react'
import {Link,useNavigate} from 'react-router-dom'
import {useAuth} from '../contexts/AuthContext'
import {isSupabaseConfigured,supabase} from '../lib/supabase'
import ClinicBrand from '../components/ClinicBrand'
import {functionErrorMessage} from '../lib/functionErrors'

export default function Login(){
 const [email,setEmail]=useState('')
 const [password,setPassword]=useState('')
 const [show,setShow]=useState(false)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [flowStarted,setFlowStarted]=useState(false)
 const {user,role,roleLoading,refreshRole}=useAuth()
 const navigate=useNavigate()

 useEffect(()=>{
  if(user&&!roleLoading&&!flowStarted){
   const registrationType=user.user_metadata?.registration_type
   navigate(role==='patient'
    ? registrationType==='owner'?'/owner-access':registrationType==='staff'?'/staff-access':'/appointment'
    : '/app',{replace:true})
  }
 },[user,role,roleLoading,flowStarted,navigate])

 async function submit(event:FormEvent){
  event.preventDefault()
  setError('')
  if(!isSupabaseConfigured){
   setError('Add your Supabase URL and publishable/anon key to .env, then restart the dev server.')
   return
  }
  setFlowStarted(true)
  setBusy(true)
  try{
   const {data,error:signInError}=await supabase.auth.signInWithPassword({email,password})
   if(signInError){
    setError(signInError.message)
    return
   }
   const {data:roleData,error:roleError}=await supabase.from('user_roles').select('role').eq('user_id',data.user.id).maybeSingle()
   if(roleError)throw roleError
   let currentRole=roleData?.role||null
   const registrationType=data.user.user_metadata?.registration_type
   if(registrationType==='owner'&&currentRole==='patient'){
    const {error:activationError}=await supabase.functions.invoke('bootstrap-owner',{body:{}})
    if(activationError)throw activationError
    await refreshRole(data.user.id)
    currentRole='super_admin'
   }
   navigate(currentRole==='patient'
    ? registrationType==='staff'?'/staff-access':'/appointment'
    : '/app',{replace:true})
  }catch(error){
   setError(await functionErrorMessage(error,'Your account was created, but access could not be activated. Verify the owner email and contact the clinic administrator.'))
  }finally{
   setBusy(false)
  }
 }

 return <div className="auth-page">
  <div className="auth-glow glow-a"/>
  <div className="auth-glow glow-b"/>
  <div className="auth-visual">
   <div className="floating-tooth">✦</div>
   <div className="tooth-orbit orbit-one"/>
   <div className="tooth-orbit orbit-two"/>
   <div className="visual-copy">
    <div className="eyebrow">A HEALTHIER SMILE STARTS HERE</div>
    <h1>Care that makes<br/><em>you smile.</em></h1>
    <p>Thoughtful dental care, beautifully managed.</p>
    <div className="trust-line"><ShieldCheck size={17}/> Secure clinic workspace</div>
   </div>
  </div>
  <div className="auth-card glass">
   <ClinicBrand/>
   <div className="eyebrow">WELCOME BACK</div>
   <h2>Sign in to your account</h2>
   <p className="muted">Patients can request appointments; clinic staff can access the workspace.</p>
   <form onSubmit={submit} className="form-stack">
    <label>Email address<input type="email" autoComplete="email" required value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@clinic.com"/></label>
    <label>Password<div className="password-wrap"><input type={show?'text':'password'} autoComplete="current-password" required value={password} onChange={event=>setPassword(event.target.value)} placeholder="Enter your password"/><button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(value=>!value)}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
    {error&&<div className="error-box" role="alert">{error}</div>}
    <button className="primary-btn full" disabled={busy}>{busy?'Signing in…':'Sign in'} <ArrowRight size={17}/></button>
   </form>
   <div className="auth-bottom">New patient? <Link to="/create-account">Create an account</Link><br/>Clinic team? <Link to="/staff-access">Request staff access</Link></div>
  </div>
 </div>
}
