import {FormEvent,useEffect,useState} from 'react'
import {ArrowRight,Eye,EyeOff,ShieldCheck} from 'lucide-react'
import {Link,useNavigate} from 'react-router-dom'
import {supabase,isSupabaseConfigured} from '../lib/supabase'
import {useAuth} from '../contexts/AuthContext'
import {staffAccessRoles,StaffAccessRole} from '../lib/staffAccess'
import ClinicBrand from '../components/ClinicBrand'
import {functionErrorMessage} from '../lib/functionErrors'

type AccountType='patient'|'staff'|'owner'

export default function CreateAccount(){
 const [name,setName]=useState('')
 const [phone,setPhone]=useState('')
 const [email,setEmail]=useState('')
 const [password,setPassword]=useState('')
 const [showPassword,setShowPassword]=useState(false)
 const [accountType,setAccountType]=useState<AccountType|null>(null)
 const [showAccountTypePicker,setShowAccountTypePicker]=useState(false)
 const [requestedRole,setRequestedRole]=useState<StaffAccessRole>('dentist')
 const [accountCreated,setAccountCreated]=useState(false)
 const [flowStarted,setFlowStarted]=useState(false)
 const [error,setError]=useState('')
 const [complete,setComplete]=useState(false)
 const [completionTitle,setCompletionTitle]=useState('')
 const [completionMessage,setCompletionMessage]=useState('')
 const [busy,setBusy]=useState(false)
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

 async function requestStaffAccess(){
  try{
   const {error:requestError}=await supabase.rpc('request_staff_access',{
    p_requested_role:requestedRole,
    p_message:null,
   })
   if(requestError){
    setError(`Your account was created, but the staff request could not be sent: ${requestError.message}`)
    return
   }
   setComplete(true)
   setCompletionTitle('Staff access requested')
   setCompletionMessage('Your request is pending administrator approval. Staff permissions are not active until it is approved.')
  }catch(requestError){
   setError(`Your account was created, but the staff request could not be sent: ${requestError instanceof Error?requestError.message:'Please try again from Staff access after signing in.'}`)
  }
 }

 async function activateOwner(userId:string){
  const {error:activationError}=await supabase.functions.invoke('bootstrap-owner',{body:{}})
  if(activationError)throw activationError
  await refreshRole(userId)
  navigate('/app',{replace:true})
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  setError('')
  if(!accountType){
   setShowAccountTypePicker(true)
   setError('Choose an account type to continue.')
   return
  }
  if(!isSupabaseConfigured){
   setError('Clinic account registration is not configured. Contact the clinic administrator.')
   return
  }

  setBusy(true)
  try{
   if(accountCreated){
    if(accountType==='staff')await requestStaffAccess()
    return
   }
   setFlowStarted(true)
   const {data,error:signUpError}=await supabase.auth.signUp({
    email:email.trim(),
    password,
    options:{
     data:{full_name:name.trim(),phone:phone.trim(),account_type:'patient',registration_type:accountType},
    },
   })
   if(signUpError)throw signUpError

   setAccountCreated(true)
   setPassword('')
   if(!data.session){
    setComplete(true)
    setCompletionTitle('Account created')
    setCompletionMessage(accountType==='patient'
     ? 'Verify your email if requested, then sign in to request an appointment.'
     : accountType==='staff'
      ? 'Verify your email if requested, sign in, and submit your selected role for administrator approval.'
      : 'Verify your email, then sign in with this account. The first owner is activated securely using the clinic owner email configured by the administrator.')
    return
   }

   if(accountType==='patient'){
    navigate('/appointment',{replace:true})
    return
   }
   if(accountType==='staff'){
    await requestStaffAccess()
    return
   }
   try{
    if(!data.user)throw new Error('The new owner account could not be verified.')
    await activateOwner(data.user.id)
   }catch(activationError){
    setError(`Your account was created, but owner access could not be activated: ${await functionErrorMessage(activationError,'Check the owner email verification and clinic setup, then try signing in again.')}`)
   }
  }catch(signUpError){
   setError(signUpError instanceof Error?signUpError.message:'Unable to create your account. Please try again.')
  }finally{
   setBusy(false)
  }
 }

 return <div className="auth-page">
  <div className="auth-glow glow-a"/>
  <div className="auth-glow glow-b"/>
  <div className="auth-visual"><div className="floating-tooth">✦</div><div className="tooth-orbit orbit-one"/><div className="tooth-orbit orbit-two"/><div className="visual-copy"><div className="eyebrow">YOUR SMILE, OUR PRIORITY</div><h1>Care that makes<br/><em>you smile.</em></h1><p>Create a patient, staff-request, or clinic-owner account.</p><div className="trust-line"><ShieldCheck size={17}/> Secure clinic account</div></div></div>
  <div className="auth-card glass">
   <ClinicBrand/>
   {complete?<><div className="eyebrow">ACCOUNT SETUP</div><h2>{completionTitle}</h2><p className="muted">{completionMessage}</p>{accountType==='staff'&&<Link className="primary-btn full" to="/staff-access?show=1">View staff-access status <ArrowRight size={17}/></Link>}{accountType!=='staff'&&<Link className="primary-btn full" to="/login">Go to sign in <ArrowRight size={17}/></Link>}{error&&<div className="error-box" role="alert">{error}</div>}</>:<>
    <div className="eyebrow">ACCOUNT REGISTRATION</div>
    <h2>Create your account</h2>
    <p className="muted">Choose an account type to see its registration form. Staff access requires approval; owner access requires the verified owner email.</p>
    <form onSubmit={submit} className="form-stack">
     {!accountCreated&&!accountType&&!showAccountTypePicker&&<button type="button" className="primary-btn full account-type-start" onClick={()=>setShowAccountTypePicker(true)}>Choose account type <ArrowRight size={17}/></button>}
     {!accountCreated&&showAccountTypePicker&&<fieldset className="account-type-fieldset"><legend>Choose account type</legend><div className="account-type-options">
      <label className="account-type-card"><input type="radio" name="account_type_choice" value="patient" checked={accountType==='patient'} onChange={()=>{setAccountType('patient');setShowAccountTypePicker(false);setError('')}}/><span><b>Patient</b><small>Book and follow your appointments.</small></span></label>
      <label className="account-type-card"><input type="radio" name="account_type_choice" value="staff" checked={accountType==='staff'} onChange={()=>{setAccountType('staff');setShowAccountTypePicker(false);setError('')}}/><span><b>Clinic staff</b><small>Choose a role; access starts after administrator approval.</small></span></label>
      <label className="account-type-card"><input type="radio" name="account_type_choice" value="owner" checked={accountType==='owner'} onChange={()=>{setAccountType('owner');setShowAccountTypePicker(false);setError('')}}/><span><b>Clinic owner</b><small>Create an owner account; elevated access is activated securely.</small></span></label>
     </div></fieldset>}
     {accountType&&<div className="account-type-selected"><div><span className="eyebrow">SELECTED ACCOUNT</span><strong>{accountType==='patient'?'Patient':accountType==='staff'?'Clinic staff':'Clinic owner'}</strong></div>{!accountCreated&&<button type="button" className="account-type-change" onClick={()=>{setAccountType(null);setShowAccountTypePicker(true);setError('')}}>Change</button>}</div>}
     {accountCreated&&<div className="notice" role="status">Account created as a patient first. Elevated access is only activated through the approved secure workflow.</div>}
     {accountType&&!accountCreated&&<>
      <label>Full name<input autoComplete="name" required maxLength={120} value={name} onChange={event=>setName(event.target.value)} placeholder="Your full name"/></label>
      <label>Phone number<input autoComplete="tel" type="tel" maxLength={40} value={phone} onChange={event=>setPhone(event.target.value)} placeholder="+92…"/></label>
      <label>Email address<input autoComplete="email" type="email" required value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com"/></label>
      <label>Password<div className="password-wrap"><input autoComplete="new-password" type={showPassword?'text':'password'} required minLength={8} value={password} onChange={event=>setPassword(event.target.value)} placeholder="At least 8 characters"/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
     </>}
     {accountType==='staff'&&<label>Staff role requested<select required value={requestedRole} onChange={event=>setRequestedRole(event.target.value as StaffAccessRole)}>{staffAccessRoles.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>}
     {accountType==='staff'&&!accountCreated&&<div className="notice" role="note">Your account is created as a patient first. The selected staff role stays pending until an administrator approves it.</div>}
     {accountType==='owner'&&!accountCreated&&<div className="notice" role="note">Owner access is activated only for the verified owner email configured by the clinic.</div>}
     {error&&<div className="error-box" role="alert">{error}</div>}
     {accountType&&<button className="primary-btn full" disabled={busy}>{busy?'Setting up account…':accountCreated?(accountType==='staff'?'Retry staff request':'Account created'):accountType==='patient'?'Create patient account':accountType==='staff'?'Create account & request staff access':'Create clinic owner account'} <ArrowRight size={17}/></button>}
    </form>
    <p className="auth-bottom">Already have an account? <Link to="/login">Sign in</Link><br/>Clinic team? <Link to="/staff-access">Request staff access</Link></p>
   </>}
  </div>
 </div>
}
