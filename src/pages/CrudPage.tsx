import {useEffect,useMemo,useRef,useState,FormEvent} from 'react'
import {Plus,Search,RefreshCw,Download,FileText,Pencil,Mail,Check,CircleDollarSign} from 'lucide-react'
import {supabase} from '../lib/supabase'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import {money,prettyDate} from '../lib/data'
import {useAuth} from '../contexts/AuthContext'
import {useSearchParams} from 'react-router-dom'
import {canAccessWorkspaceSection} from '../lib/access'

type Kind='patients'|'appointments'|'invoices'|'staff'|'inventory'|'treatments'|'reports'|'settings'
type Field={name:string;label:string;type?:string;required?:boolean;placeholder?:string;defaultValue?:string;options?:{value:string;label:string}[]}
type RecordRow=Record<string,unknown>
type PaymentMethod='cash'|'bank_transfer'|'card'|'jazzcash'|'easypaisa'|'other'

const paymentMethods:{value:PaymentMethod;label:string}[]=[
 {value:'cash',label:'Cash'},
 {value:'bank_transfer',label:'Bank transfer'},
 {value:'card',label:'Card'},
 {value:'jazzcash',label:'JazzCash'},
 {value:'easypaisa',label:'Easypaisa'},
 {value:'other',label:'Other'},
]

function invoiceBalance(row:RecordRow){
 if(row.status==='refunded')return 0
 return Math.max(Number(row.total_amount||0)-Number(row.paid_amount||0),0)
}

const config:Record<Kind,{title:string;desc:string;table:string;fields:Field[];columns:string[]}> = {
 patients:{title:'Patients',desc:'Maintain patient records with their latest appointment status and outstanding balance.',table:'patients',fields:[{name:'full_name',label:'Full name',required:true},{name:'phone',label:'Phone number'},{name:'email',label:'Email',type:'email'},{name:'date_of_birth',label:'Date of birth',type:'date'},{name:'gender',label:'Gender'}],columns:['patient_code','full_name','phone','email','appointment_status','remaining_balance','created_at']},
 appointments:{title:'Appointments',desc:'Patient-submitted bookings are marked as pending requests until the clinic confirms them.',table:'appointments',fields:[{name:'patient_id',label:'Patient',required:true},{name:'dentist_id',label:'Dentist'},{name:'starts_at',label:'Start date and time',type:'datetime-local',required:true},{name:'duration_minutes',label:'Duration in minutes',type:'number'},{name:'reason',label:'Visit reason'},{name:'status',label:'Status'}],columns:['starts_at','patient_id','status','reason']},
 invoices:{title:'Invoices & billing',desc:'Create invoices and clearly track the amount still payable.',table:'invoices',fields:[{name:'patient_id',label:'Patient',required:true},{name:'total_amount',label:'Total amount (PKR)',type:'number',required:true},{name:'paid_amount',label:'Paid amount (PKR)',type:'number'},{name:'due_date',label:'Due date',type:'date'}],columns:['invoice_number','patient_id','total_amount','paid_amount','remaining_amount','status','issued_at']},
 staff:{title:'Staff',desc:'Manage clinic team directory and active status.',table:'staff',fields:[{name:'full_name',label:'Full name',required:true},{name:'job_title',label:'Job title',required:true},{name:'email',label:'Email',type:'email'},{name:'phone',label:'Phone'}],columns:['full_name','job_title','email','phone','active']},
 inventory:{title:'Inventory',desc:'Track dental supplies, quantities and reorder levels.',table:'inventory_products',fields:[{name:'name',label:'Product name',required:true,placeholder:'e.g. Dental gloves'},{name:'quantity',label:'Quantity',type:'number',defaultValue:'0'},{name:'unit',label:'Unit',placeholder:'e.g. box, bottle, piece',defaultValue:'pcs'},{name:'sku',label:'SKU (optional)',placeholder:'Leave blank if not used'},{name:'minimum_quantity',label:'Low-stock alert at',type:'number',placeholder:'Optional'}],columns:['name','sku','quantity','minimum_quantity','unit']},
 treatments:{title:'Treatments',desc:'View and maintain the clinic treatment catalogue.',table:'treatments',fields:[{name:'name',label:'Treatment name',required:true},{name:'description',label:'Description'},{name:'base_price',label:'Base price (PKR)',type:'number'}],columns:['name','description','base_price']},
 reports:{title:'Reports',desc:'Review operational summaries from connected clinic records.',table:'invoices',fields:[],columns:['invoice_number','patient_id','total_amount','paid_amount','remaining_amount','status','issued_at']},
 settings:{title:'Settings',desc:'Manage clinic configuration stored securely in Supabase.',table:'clinic_settings',fields:[{name:'setting_key',label:'Setting key',required:true},{name:'setting_value',label:'JSON value',required:true}],columns:['setting_key','setting_value','updated_at']}
}

const titles:Record<Kind,string>={patients:'patient',appointments:'appointment',invoices:'invoice',staff:'staff member',inventory:'product',treatments:'treatment',reports:'report',settings:'setting'}
const appointmentStatuses=['scheduled','confirmed','checked_in','in_progress','completed','cancelled','no_show'].map(value=>({value,label:value==='completed'?'Done':value.replace(/_/g,' ')}))

export default function CrudPage({kind}:{kind:Kind}){
 const {role,user}=useAuth()
 const [searchParams,setSearchParams]=useSearchParams()
 const c=config[kind]
 const canViewInvoices=canAccessWorkspaceSection(role,'invoices')
 const canManage=kind==='patients'
  ? ['super_admin','clinic_admin','receptionist','dentist'].includes(role||'')
  : kind==='appointments'
   ? ['super_admin','clinic_admin','receptionist','dentist','dental_assistant'].includes(role||'')
   : kind==='invoices'
    ? ['super_admin','clinic_admin','receptionist','accountant'].includes(role||'')
    : kind==='inventory'
     ? ['super_admin','clinic_admin','inventory_manager'].includes(role||'')
     : ['super_admin','clinic_admin'].includes(role||'')
 const [rows,setRows]=useState<RecordRow[]>([])
 const [dataOwnerId,setDataOwnerId]=useState<string|null>(null)
 const [patients,setPatients]=useState<{id:string;full_name:string;patient_code:string;email:string|null}[]>([])
 const [dentists,setDentists]=useState<{id:string;full_name:string;job_title:string}[]>([])
 const [loading,setLoading]=useState(true)
 const [query,setQuery]=useState('')
 const [open,setOpen]=useState(false)
 const [editing,setEditing]=useState<RecordRow|null>(null)
 const [error,setError]=useState('')
 const [info,setInfo]=useState('')
 const [saving,setSaving]=useState(false)
 const [mailing,setMailing]=useState<string|null>(null)
 const [updatingAppointmentId,setUpdatingAppointmentId]=useState<string|null>(null)
 const [collectingInvoice,setCollectingInvoice]=useState<RecordRow|null>(null)
 const [collectAmount,setCollectAmount]=useState('')
 const [collectMethod,setCollectMethod]=useState<PaymentMethod>('cash')
 const [collectReference,setCollectReference]=useState('')
 const [collecting,setCollecting]=useState(false)
 const loadRequest=useRef(0)

 async function load(){
  const requestId=++loadRequest.current
  const isCurrent=()=>requestId===loadRequest.current
  setLoading(true)
  setError('')
  setRows([])
  setPatients([])
  setDentists([])
  setDataOwnerId(null)
  try{
   const sortColumn=kind==='settings'?'updated_at':'created_at'
   const {data,error:loadError}=await supabase.from(c.table).select('*').order(sortColumn,{ascending:false}).limit(300)
   if(!isCurrent())return
   if(loadError){
    setRows([])
    setError(loadError.message)
   }else if(kind==='patients'){
    const patientRows=data||[]
    const {data:appointmentRows,error:appointmentError}=await supabase.from('appointments').select('patient_id,status,starts_at,created_by').order('starts_at',{ascending:false}).limit(1000)
    if(!isCurrent())return
    if(appointmentError)setError(previous=>[previous,`Unable to load appointment status: ${appointmentError.message}`].filter(Boolean).join(' '))
    const now=Date.now()
    const latestAppointments=new Map<string,{status:string;created_by:string|null;startsAt:number}>()
    ;(appointmentRows||[]).forEach(appointment=>{
     const startsAt=new Date(appointment.starts_at).getTime()
     const current=latestAppointments.get(appointment.patient_id)
     const candidateIsPast=startsAt<=now
     const currentIsPast=current?current.startsAt<=now:false
     const shouldReplace=!current||(candidateIsPast&&!currentIsPast)||(candidateIsPast===currentIsPast&&(candidateIsPast?startsAt>current.startsAt:startsAt<current.startsAt))
     if(shouldReplace)latestAppointments.set(appointment.patient_id,{status:appointment.status,created_by:appointment.created_by,startsAt})
    })
    const balances=new Map<string,number>()
    let balancesAvailable=true
    if(canViewInvoices){
     const {data:invoiceRows,error:invoiceError}=await supabase.from('invoices').select('patient_id,total_amount,paid_amount,status').limit(1000)
     if(!isCurrent())return
     if(invoiceError){
      balancesAvailable=false
      setError(previous=>[previous,`Unable to load patient balances: ${invoiceError.message}`].filter(Boolean).join(' '))
     }else{
      ;(invoiceRows||[]).forEach(invoice=>{
       if(invoice.status==='refunded')return
       const balance=Math.max(Number(invoice.total_amount||0)-Number(invoice.paid_amount||0),0)
       balances.set(invoice.patient_id,(balances.get(invoice.patient_id)||0)+balance)
      })
     }
    }
    setRows(patientRows.map(patient=>{
     const latest=latestAppointments.get(patient.id)
     return {
      ...patient,
      appointment_status:latest?.created_by&&latest.status==='scheduled'?'request_pending':latest?.status||null,
      remaining_balance:canViewInvoices?(balancesAvailable?balances.get(patient.id)||0:null):null,
     }
    }))
   }else{
    setRows(data||[])
   }
   if(kind==='appointments'||kind==='invoices'||kind==='reports'){
    const {data:patientRows,error:patientError}=await supabase.from('patients').select('id,full_name,patient_code,email').order('full_name').limit(500)
    if(!isCurrent())return
    if(patientError)setError(previous=>[previous,`Unable to load patients: ${patientError.message}`].filter(Boolean).join(' '))
    setPatients(patientRows||[])
   }
   if(kind==='appointments'){
    const {data:staffRows,error:staffError}=await supabase.from('staff').select('id,full_name,job_title').eq('active',true).order('full_name').limit(500)
    if(!isCurrent())return
    if(staffError)setError(previous=>[previous,`Unable to load dentists: ${staffError.message}`].filter(Boolean).join(' '))
    setDentists((staffRows||[]).filter(row=>/dentist/i.test(row.job_title)))
   }
   setDataOwnerId(user?.id||null)
  }catch(loadError){
   if(!isCurrent())return
   setRows([])
   setDataOwnerId(user?.id||null)
   setError(loadError instanceof Error?loadError.message:'Unable to load clinic records.')
  }finally{
   if(isCurrent())setLoading(false)
  }
 }
 useEffect(()=>{
  void load()
  return()=>{loadRequest.current++}
 },[kind,user?.id,role])
 useEffect(()=>{
  if(kind!=='appointments'||searchParams.get('new')!=='1')return
  setEditing(null)
  setError('')
  setOpen(true)
 },[kind,searchParams])

 const filtered=useMemo(()=>rows.filter(row=>JSON.stringify(row).toLowerCase().includes(query.toLowerCase())),[rows,query])
 const recordsLoading=loading||dataOwnerId!==user?.id
 const columns=c.columns.filter(column=>!(kind==='patients'&&column==='remaining_balance'&&!canViewInvoices))

 function openCreate(){
  setEditing(null)
  setError('')
  setOpen(true)
 }
 function openCollectPayment(row:RecordRow){
  setCollectingInvoice(row)
  setCollectAmount(invoiceBalance(row).toFixed(2))
  setCollectMethod('cash')
  setCollectReference('')
  setError('')
  setInfo('')
 }
 async function submitPayment(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!collectingInvoice)return
  const amount=Number(collectAmount)
  const remaining=invoiceBalance(collectingInvoice)
  if(!Number.isFinite(amount)||amount<=0||amount>remaining){
   setError(`Enter an amount greater than zero and no more than ${money(remaining)}.`)
   return
  }
  setCollecting(true)
  setError('')
  try{
   const {error:paymentError}=await supabase.rpc('collect_invoice_payment',{
    p_invoice_id:String(collectingInvoice.id),
    p_amount:amount,
    p_method:collectMethod,
    p_reference:collectReference.trim()||null,
   })
   if(paymentError)throw new Error(paymentError.message)
   setCollectingInvoice(null)
   await load()
   setInfo(`Payment collected: ${money(amount)}. Remaining balance: ${money(Math.max(remaining-amount,0))}.`)
  }catch(paymentError){
   setError(paymentError instanceof Error?paymentError.message:'Unable to collect this payment.')
  }finally{
   setCollecting(false)
  }
 }
 async function markAppointmentDone(appointmentId:string){
  setUpdatingAppointmentId(appointmentId)
  setError('')
  setInfo('')
  try{
   const {error:updateError}=await supabase.from('appointments').update({status:'completed'}).eq('id',appointmentId)
   if(updateError){
    setError(updateError.message)
    return
   }
   await load()
   setInfo('Appointment marked done. The patient will see “Check-up completed” in their appointment list.')
  }catch(updateError){
   setError(updateError instanceof Error?updateError.message:'Unable to mark the appointment done.')
  }finally{
   setUpdatingAppointmentId(null)
  }
 }
 function closeModal(){
  setOpen(false)
  if(searchParams.has('new')){
   const next=new URLSearchParams(searchParams)
   next.delete('new')
   setSearchParams(next,{replace:true})
  }
 }
 function openEdit(row:RecordRow){
  setEditing(row)
  setError('')
  setOpen(true)
 }
 async function emailPatient(appointmentId:string){
  setMailing(appointmentId)
  setError('')
  setInfo('')
  try{
   const {error:emailError}=await supabase.functions.invoke('send-appointment-email',{body:{appointment_id:appointmentId}})
   if(emailError)throw emailError
   setInfo('Appointment status email sent to the patient.')
  }catch(emailError){
   setError(emailError instanceof Error?emailError.message:'Unable to send the appointment email.')
  }finally{
   setMailing(null)
  }
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  setSaving(true)
  setError('')
  setInfo('')
  const form=new FormData(event.currentTarget)
  const payload:RecordRow={}
  c.fields.forEach(field=>{
   const value=String(form.get(field.name)||'')
   if(value!=='')payload[field.name]=field.type==='number'?Number(value):value
  })
  if(kind==='appointments'&&payload.starts_at){
   const startsAt=new Date(String(payload.starts_at))
   if(Number.isNaN(startsAt.getTime())){setError('Enter a valid appointment date and time.');setSaving(false);return}
   payload.starts_at=startsAt.toISOString()
  }
  if(kind==='settings'){
   try{payload.setting_value=JSON.parse(String(form.get('setting_value')||''))}
   catch{setError('Enter a valid JSON value, for example {"phone":"+92..."}');setSaving(false);return}
  }
  if(kind==='invoices'){
   const total=Number(payload.total_amount||0)
   const paid=Number(payload.paid_amount||0)
   if(paid>total){setError('Paid amount cannot be greater than the invoice total.');setSaving(false);return}
   payload.invoice_number=`AY-${Date.now().toString().slice(-8)}`
   payload.status=paid>=total?'paid':paid>0?'partially_paid':'unpaid'
  }

  const appointmentNotificationChanged=kind==='appointments'&&editing&&(
   payload.status!==undefined&&payload.status!==editing.status||
   payload.starts_at!==undefined&&payload.starts_at!==new Date(String(editing.starts_at)).toISOString()||
   payload.patient_id!==undefined&&payload.patient_id!==editing.patient_id
  )
  try{
   const result=editing
    ? await supabase.from(c.table).update(payload).eq('id',String(editing.id)).select('id').single()
    : await supabase.from(c.table).insert(payload).select('id').single()
   if(result.error){
    setError(result.error.message)
    return
   }
   let emailWarning=''
   let emailSent=false
   if(kind==='appointments'&&!editing){
    const patient=patients.find(item=>item.id===String(payload.patient_id))
    if(!patient?.email)emailWarning='Appointment created, but the selected patient has no email address on file.'
    else{
     try{
      const {error:emailError}=await supabase.functions.invoke('send-appointment-email',{body:{appointment_id:String(result.data.id)}})
      if(emailError)emailWarning=`Appointment created, but its email could not be sent: ${emailError.message}`
      else emailSent=true
     }catch(emailError){
      emailWarning=`Appointment created, but its email could not be sent: ${emailError instanceof Error?emailError.message:'Email service unavailable.'}`
     }
    }
   }else if(appointmentNotificationChanged&&editing){
    try{
     const {error:emailError}=await supabase.functions.invoke('send-appointment-email',{body:{appointment_id:String(editing.id)}})
     if(emailError)emailWarning=`Appointment updated, but its email update could not be sent: ${emailError.message}`
     else emailSent=true
    }catch(emailError){
     emailWarning=`Appointment updated, but its email update could not be sent: ${emailError instanceof Error?emailError.message:'Email service unavailable.'}`
    }
   }
   closeModal()
   await load()
   if(emailWarning)setError(emailWarning)
   else if(emailSent)setInfo(kind==='appointments'&&!editing?'Appointment created and an email was sent to the patient.':'Appointment updated and an email was sent to the patient.')
  }catch(saveError){
   setError(saveError instanceof Error?saveError.message:'Unable to save this record.')
  }finally{
   setSaving(false)
  }
 }

 function cell(column:string,value:unknown,row?:RecordRow){
  if(kind==='appointments'&&column==='status'&&row?.created_by&&value==='scheduled')return 'Patient request — pending confirmation'
  if(kind==='appointments'&&column==='status'&&value==='completed')return 'Done'
  if(column==='appointment_status'){
   if(value==='request_pending')return 'Request pending'
   if(value==='completed')return 'Done'
   if(value!=null)return String(value).replace(/_/g,' ')
  }
  if(column==='remaining_balance')return value==null?'—':money(Number(value)||0)
  if(column==='remaining_amount'){
   return money(row?invoiceBalance(row):0)
  }
  if(value==null||value==='')return '—'
  if(column.includes('amount')||column==='base_price')return money(Number(value))
  if(column.endsWith('_at')||column==='due_date'||column==='updated_at')return prettyDate(String(value))
  if(column==='active')return value===true?'Active':'Inactive'
  if(column==='patient_id'){
   return patients.find(patient=>patient.id===String(value))?.full_name||String(value).slice(0,8)+'…'
  }
  if(column==='dentist_id')return String(value).slice(0,8)+'…'
  if(column==='setting_value')return JSON.stringify(value)
  return String(value)
 }

 function fieldsForForm(){
  return c.fields.map(field=>{
   let options=field.options
   if(field.name==='patient_id')options=patients.map(patient=>({value:patient.id,label:`${patient.full_name} (${patient.patient_code})`}))
   if(field.name==='dentist_id')options=[{value:'',label:'Not assigned'},...dentists.map(dentist=>({value:dentist.id,label:`${dentist.full_name} — ${dentist.job_title}`}))]
   if(field.name==='status'&&kind==='appointments')options=appointmentStatuses
   const value=editing?.[field.name]
   const dateValue=field.type==='datetime-local'&&value?new Date(String(value).replace(' ','T')):null
   const localDateValue=dateValue?new Date(dateValue.getTime()-dateValue.getTimezoneOffset()*60_000).toISOString().slice(0,16):''
   const initial=field.name==='setting_value'?(value===undefined?'{}':JSON.stringify(value,null,2)):field.type==='datetime-local'&&value?localDateValue:value==null?(field.defaultValue||''):String(value)
   if(options)return <label key={field.name}>{field.label}<select name={field.name} required={field.required} defaultValue={initial}><option value="" disabled={field.required}>Choose {field.label.toLowerCase()}</option>{options.map(option=><option key={option.value||'none'} value={option.value}>{option.label}</option>)}</select></label>
   if(field.name==='setting_value')return <label key={field.name}>{field.label}<textarea name={field.name} required={field.required} defaultValue={initial} rows={5} spellCheck={false}/></label>
   return <label key={field.name}>{field.label}<input name={field.name} type={field.type||'text'} required={field.required} min={field.type==='number'?(field.name==='duration_minutes'?5:0):undefined} max={field.name==='duration_minutes'?480:undefined} placeholder={field.placeholder} defaultValue={initial}/></label>
  })
 }

 return <>
  <PageHeader eyebrow="CLINIC MANAGEMENT" title={c.title} description={c.desc} action={canManage&&c.fields.length>0&&kind!=='reports'?<button className="primary-btn" onClick={openCreate}><Plus size={17}/> Add {titles[kind]}</button>:undefined}/>
  <div className="panel glass table-panel">
   <div className="table-toolbar">
    <div className="search-input"><Search size={17}/><input aria-label={`Search ${c.title}`} placeholder={`Search ${c.title.toLowerCase()}…`} value={query} onChange={event=>setQuery(event.target.value)}/></div>
    <button className="secondary-btn compact" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    {(kind==='invoices'||kind==='reports')&&<button className="secondary-btn compact" onClick={()=>window.print()}><Download size={15}/> Print report</button>}
   </div>
   {error&&<div className="error-box" role="alert">{error}</div>}
   {info&&<div className="notice" role="status">{info}</div>}
   {recordsLoading?<div className="empty-state">Loading records…</div>:filtered.length===0?<div className="empty-state"><FileText size={28}/><b>No records found</b><span>{query?'Try another search.':'Records will appear here after they are added.'}</span></div>:<div className="table-scroll"><table><thead><tr>{columns.map(column=><th key={column}>{column==='remaining_amount'||column==='remaining_balance'?'Amount remaining':column==='appointment_status'?'Latest appointment':column.replace(/_/g,' ')}</th>)}{(kind==='settings'||kind==='appointments'||kind==='invoices')&&<th>Actions</th>}</tr></thead><tbody>{filtered.map((row,index)=><tr key={String(row.id||index)}>{columns.map(column=><td key={column} className={column==='remaining_amount'||column==='remaining_balance'?'invoice-balance':column==='appointment_status'&&row.appointment_status==='completed'?'patient-done-status':column==='appointment_status'&&row.appointment_status==='request_pending'?'appointment-request-status':kind==='appointments'&&column==='status'&&Boolean(row.created_by)&&row.status==='scheduled'?'appointment-request-status':''}>{cell(column,row[column],row)}</td>)}{(kind==='settings'||kind==='appointments'||kind==='invoices')&&<td><div className="row-actions">{kind!=='invoices'&&<button className="secondary-btn compact" onClick={()=>openEdit(row)}><Pencil size={14}/> {kind==='appointments'?'Manage':'Edit'}</button>}{kind==='appointments'&&row.status!=='completed'&&row.status!=='cancelled'&&row.status!=='no_show'&&<button className="secondary-btn compact" disabled={updatingAppointmentId===String(row.id)} onClick={()=>void markAppointmentDone(String(row.id))}><Check size={14}/>{updatingAppointmentId===String(row.id)?'Updating…':'Mark done'}</button>}{kind==='appointments'&&<button className="secondary-btn compact" disabled={mailing===String(row.id)} onClick={()=>void emailPatient(String(row.id))}><Mail size={14}/>{mailing===String(row.id)?'Sending…':'Email patient'}</button>}{kind==='invoices'&&invoiceBalance(row)>0&&<button className="primary-btn compact" disabled={collecting&&collectingInvoice?.id===row.id} onClick={()=>openCollectPayment(row)}><CircleDollarSign size={14}/>{collecting&&collectingInvoice?.id===row.id?'Collecting…':'Collect payment'}</button>}{kind==='invoices'&&invoiceBalance(row)<=0&&<span className="muted">Paid in full</span>}</div></td>}</tr>)}</tbody></table></div>}
  </div>
  {open&&<Modal title={`${editing?'Edit':'Add'} ${titles[kind]}`} onClose={closeModal}><form className="form-stack" onSubmit={submit}>{fieldsForForm()}{error&&<div className="error-box" role="alert">{error}</div>}<button className="primary-btn full" disabled={saving}>{saving?'Saving…':editing?'Save changes':'Save record'}</button></form></Modal>}
  {collectingInvoice&&<Modal title={`Collect payment · ${patients.find(patient=>patient.id===String(collectingInvoice.patient_id))?.full_name||'Patient'}`} onClose={()=>{if(!collecting)setCollectingInvoice(null)}}><form className="form-stack" onSubmit={submitPayment}><div className="notice" role="note">Invoice {String(collectingInvoice.invoice_number||'')} · Remaining balance <strong>{money(invoiceBalance(collectingInvoice))}</strong></div><label>Amount to collect (PKR)<input type="number" min="0.01" step="0.01" max={invoiceBalance(collectingInvoice)} required value={collectAmount} onChange={event=>setCollectAmount(event.target.value)}/></label><label>Payment method<select required value={collectMethod} onChange={event=>setCollectMethod(event.target.value as PaymentMethod)}>{paymentMethods.map(method=><option key={method.value} value={method.value}>{method.label}</option>)}</select></label><label>Reference or receipt number <span className="muted">(optional)</span><input type="text" maxLength={200} value={collectReference} onChange={event=>setCollectReference(event.target.value)} placeholder="Enter receipt or transaction reference"/></label>{error&&<div className="error-box" role="alert">{error}</div>}<button className="primary-btn full" disabled={collecting}>{collecting?'Recording payment…':'Collect payment'}</button></form></Modal>}
 </>
}
