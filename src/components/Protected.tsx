import {ReactNode,useState} from 'react'
import {Navigate} from 'react-router-dom'
import {useAuth} from '../contexts/AuthContext'

export default function Protected({children}:{children:ReactNode}){
 const {user,loading,role,roleLoading,roleError,signOut}=useAuth()
 const [signOutError,setSignOutError]=useState('')
 if(loading||user&&roleLoading)return <div className="center-screen">Loading secure workspace…</div>
 if(!user)return <Navigate to="/login" replace/>
 if(role==='patient')return <Navigate to={user.user_metadata?.registration_type==='staff'?'/staff-access':'/appointment'} replace/>

 const schemaMissing=/Could not find the table ['"]?public\.user_roles/i.test(roleError)||roleError.includes('PGRST205')
 const permissionsMissing=/permission denied for table user_roles/i.test(roleError)
 if(roleError||!role){
  return <div className="center-screen"><div className="access-message">
   <h2>{schemaMissing?'Supabase database setup required':permissionsMissing?'Supabase table permissions need updating':'Clinic access not assigned'}</h2>
   {schemaMissing
    ? <><p>The connected Supabase project does not have the <code>public.user_roles</code> table yet, so clinic access cannot be checked.</p><p>In Supabase SQL Editor, run the pending files from <code>supabase/migrations</code> in order (<code>001</code> through <code>005</code>). Do not rerun migrations that already succeeded.</p><p>After the schema is installed, an administrator must assign your existing staff account a clinic role using the trusted-account instructions in the project README. Then refresh this page.</p></>
    : permissionsMissing
     ? <><p>The connected Supabase project has the role table, but the signed-in app cannot read it because the required PostgreSQL table grants are missing.</p><p>In Supabase SQL Editor, run <code>supabase/migrations/007_authenticated_table_grants.sql</code>, then refresh this page.</p></>
     : <p>{roleError||'Ask your clinic administrator to assign a role to your account.'}</p>}
   {signOutError&&<div className="error-box" role="alert">{signOutError}</div>}
   <button className="secondary-btn" onClick={()=>{setSignOutError('');void signOut().catch(error=>setSignOutError(error instanceof Error?error.message:'Unable to sign out. Please try again.'))}}>Sign out</button>
  </div></div>
 }
 return <>{children}</>
}
