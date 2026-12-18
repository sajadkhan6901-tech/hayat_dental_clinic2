import {FunctionsHttpError} from '@supabase/supabase-js'

export async function functionErrorMessage(error:unknown,fallback:string){
 if(error instanceof FunctionsHttpError){
  try{
   const body:unknown=await error.context.json()
   if(typeof body==='object'&&body!==null&&'error' in body&&typeof body.error==='string')return body.error
  }catch{
   return error.message
  }
 }
 return error instanceof Error?error.message:fallback
}
