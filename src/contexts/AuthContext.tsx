import {createContext,useCallback,useContext,useEffect,useRef,useState,ReactNode} from 'react'
import {Session,User} from '@supabase/supabase-js'
import {supabase} from '../lib/supabase'
import {Role} from '../lib/types'
type AuthValue={session:Session|null;user:User|null;role:Role|null;loading:boolean;roleLoading:boolean;roleError:string;refreshRole:(userId?:string)=>Promise<void>;signOut:()=>Promise<void>}
const C=createContext<AuthValue>({session:null,user:null,role:null,loading:true,roleLoading:false,roleError:'',refreshRole:async()=>{},signOut:async()=>{}})
export function AuthProvider({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null),[role,setRole]=useState<Role|null>(null),[loading,setLoading]=useState(true),[roleLoading,setRoleLoading]=useState(false),[roleError,setRoleError]=useState('')
 const roleRequest=useRef(0)
 useEffect(()=>{supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false)})
 const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{setSession(s);setLoading(false)})
 return()=>subscription.unsubscribe()},[])
 const refreshRole=useCallback(async(userId?:string)=>{
  const targetUserId=userId||session?.user.id
  if(!targetUserId){setRole(null);setRoleError('');setRoleLoading(false);return}
  const requestId=++roleRequest.current
  setRoleLoading(true)
  setRoleError('')
  try{
   const {data,error}=await supabase.from('user_roles').select('role').eq('user_id',targetUserId).maybeSingle()
   if(error)throw error
   if(requestId===roleRequest.current)setRole((data?.role as Role)||null)
  }catch(error){
   const message=error instanceof Error?error.message:'Unable to verify your clinic role.'
   if(requestId===roleRequest.current){setRole(null);setRoleError(message)}
   throw error
  }finally{
   if(requestId===roleRequest.current)setRoleLoading(false)
  }
 },[session])
 useEffect(()=>{const requestId=++roleRequest.current;if(!session?.user){setRole(null);setRoleError('');setRoleLoading(false);return}
  setRoleLoading(true)
  setRoleError('')
  supabase.from('user_roles').select('role').eq('user_id',session.user.id).maybeSingle().then(({data,error})=>{if(requestId!==roleRequest.current)return;setRole((data?.role as Role)||null);setRoleError(error?.message||'');setRoleLoading(false)},error=>{if(requestId!==roleRequest.current)return;setRole(null);setRoleError(error instanceof Error?error.message:'Unable to verify your clinic role.');setRoleLoading(false)})
  return()=>{if(requestId===roleRequest.current)roleRequest.current++}
 },[session])
 return <C.Provider value={{session,user:session?.user||null,role,loading,roleLoading,roleError,refreshRole,signOut:async()=>{const {error}=await supabase.auth.signOut();if(error)throw error}}}>{children}</C.Provider>
}
export const useAuth=()=>useContext(C)
