import {useState} from 'react'
import {LogOut} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'

export default function SignOutButton({className='signout-button'}:{className?:string}){
 const {signOut}=useAuth()
 const [error,setError]=useState('')
 async function logout(){
  setError('')
  try{await signOut()}
  catch(error){setError(error instanceof Error?error.message:'Unable to sign out. Please try again.')}
 }
 return <>
  <button className={className} aria-label="Sign out" title="Sign out" onClick={()=>void logout()}><LogOut size={16}/><span>Sign out</span></button>
  {error&&<div className="error-box" role="alert">{error}</div>}
 </>
}
