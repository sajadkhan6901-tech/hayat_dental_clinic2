import { supabase } from './supabase'
export async function listRows<T>(table:string, select='*'):Promise<T[]> {
  const {data,error}=await supabase.from(table).select(select).order('created_at',{ascending:false}).limit(200)
  if(error) throw error
  return (data||[]) as T[]
}
export async function insertRow<T>(table:string, values:Record<string,unknown>):Promise<T> {
  const {data,error}=await supabase.from(table).insert(values).select().single()
  if(error) throw error
  return data as T
}
export async function updateRow(table:string,id:string,values:Record<string,unknown>) {
  const {error}=await supabase.from(table).update(values).eq('id',id)
  if(error) throw error
}
export function money(value:number){return new Intl.NumberFormat('en-PK',{style:'currency',currency:'PKR',maximumFractionDigits:0}).format(value||0)}
export function prettyDate(value:string){return new Date(value).toLocaleDateString('en-PK',{day:'numeric',month:'short',year:'numeric'})}
