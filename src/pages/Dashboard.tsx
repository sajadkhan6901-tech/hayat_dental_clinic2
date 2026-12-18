import {useEffect,useState} from 'react'
import {motion} from 'framer-motion'
import {CalendarDays,Users,Wallet,Clock3,ArrowUpRight,Plus,Activity,AlertCircle,LucideIcon} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {money} from '../lib/data'
import PageHeader from '../components/PageHeader'
import {Link} from 'react-router-dom'
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from 'recharts'
import {useAuth} from '../contexts/AuthContext'
import {canAccessWorkspaceSection,WorkspaceSection} from '../lib/access'

type UpcomingAppointment={id:string;starts_at:string;status:string;reason:string|null;created_by:string|null;patients:{full_name:string}[]|null}
type AppointmentBar={day:string;visits:number}

function getWeek(){
 const start=new Date()
 start.setHours(0,0,0,0)
 start.setDate(start.getDate()-((start.getDay()+6)%7))
 return Array.from({length:7},(_,index)=>{
  const date=new Date(start)
  date.setDate(start.getDate()+index)
  return {date,day:date.toLocaleDateString(undefined,{weekday:'short'})}
 })
}

export default function Dashboard(){
 const {role,user}=useAuth()
 const canViewPatients=canAccessWorkspaceSection(role,'patients')
 const canViewAppointments=canAccessWorkspaceSection(role,'appointments')
 const canViewInvoices=canAccessWorkspaceSection(role,'invoices')
 const [stats,setStats]=useState({patients:0,appointments:0,invoices:0,revenue:0})
 const [recent,setRecent]=useState<UpcomingAppointment[]>([])
 const [chartData,setChartData]=useState<AppointmentBar[]>(()=>getWeek().map(day=>({day:day.day,visits:0})))
 const [loadedUserId,setLoadedUserId]=useState<string|null>(null)
 const [error,setError]=useState('')
 const dashboardReady=Boolean(user?.id&&loadedUserId===user.id)

 useEffect(()=>{
  let active=true
  setStats({patients:0,appointments:0,invoices:0,revenue:0})
  setRecent([])
  setChartData(getWeek().map(day=>({day:day.day,visits:0})))
  setLoadedUserId(null)
  setError('')
  async function load(){
   try{
    const week=getWeek()
    const weekEnd=new Date(week[6].date)
    weekEnd.setDate(weekEnd.getDate()+1)
    const [patients,appointments,invoices,weekAppointments,upcoming]=await Promise.all([
     canViewPatients?supabase.from('patients').select('*',{count:'exact',head:true}):Promise.resolve(null),
     canViewAppointments?supabase.from('appointments').select('*',{count:'exact',head:true}):Promise.resolve(null),
     canViewInvoices?supabase.from('invoices').select('total_amount,paid_amount'):Promise.resolve(null),
     canViewAppointments?supabase.from('appointments').select('starts_at').gte('starts_at',week[0].date.toISOString()).lt('starts_at',weekEnd.toISOString()):Promise.resolve(null),
     canViewAppointments?supabase.from('appointments').select('id,starts_at,status,reason,created_by,patients(full_name)').order('starts_at',{ascending:true}).gte('starts_at',new Date().toISOString()).limit(5):Promise.resolve(null)
    ])
    if(!active)return
    const failures=[patients?.error,appointments?.error,invoices?.error,weekAppointments?.error,upcoming?.error].filter(Boolean)
    if(failures.length){
     setError(`Some dashboard data is unavailable: ${failures.map(failure=>failure?.message).join(' ')}`)
     return
    }
    const invoiceRows=invoices?.data||[]
    setStats({patients:patients?.count||0,appointments:appointments?.count||0,invoices:invoiceRows.length,revenue:invoiceRows.reduce((total,row)=>total+Number(row.paid_amount||0),0)})
    const visitsByDate=new Map<string,number>()
    ;(weekAppointments?.data||[]).forEach(row=>{
     const key=new Date(row.starts_at).toLocaleDateString()
     visitsByDate.set(key,(visitsByDate.get(key)||0)+1)
    })
    setChartData(week.map(day=>({day:day.day,visits:visitsByDate.get(day.date.toLocaleDateString())||0})))
    setRecent(upcoming?.data||[])
    setLoadedUserId(user?.id||null)
   }catch(loadError){
    if(active)setError(loadError instanceof Error?loadError.message:'Unable to load clinic dashboard data.')
   }
  }
  void load()
  return()=>{active=false}
 },[user?.id,canViewPatients,canViewAppointments,canViewInvoices])

 const cards:[string,string|number,LucideIcon,string,string][]=[
  ...(canViewPatients?[['Total patients',dashboardReady?stats.patients:'—',Users,'Registered patient records','/app/patients'] as [string,string|number,LucideIcon,string,string]]:[]),
  ...(canViewAppointments?[['Appointments',dashboardReady?stats.appointments:'—',CalendarDays,'All scheduled visits','/app/appointments'] as [string,string|number,LucideIcon,string,string]]:[]),
  ...(canViewInvoices?[['Invoices issued',dashboardReady?stats.invoices:'—',Wallet,'Billing records','/app/invoices'],['Payments collected',dashboardReady?money(stats.revenue):'—',Activity,'Recorded payments','/app/invoices']] as [string,string|number,LucideIcon,string,string][]:[])
 ]
 const visibleChartData=dashboardReady?chartData:getWeek().map(day=>({day:day.day,visits:0}))
 const visibleRecent=dashboardReady?recent:[]
 const quickLinks:[WorkspaceSection,string,string][]=[
  ['patients','/app/patients','Patients'],
  ['appointments','/app/appointments','Appointments'],
  ['invoices','/app/invoices','Billing & invoices'],
  ['staff','/app/staff','Staff directory'],
  ['inventory','/app/inventory','Inventory'],
  ['treatments','/app/treatments','Treatments'],
  ['reports','/app/reports','Reports'],
 ]

 return <>
  <PageHeader eyebrow="CLINIC OVERVIEW" title="Good day. Here's your clinic." description="A clear view of today's activity and clinic operations." action={canViewAppointments?<Link to="/app/appointments?new=1" className="primary-btn"><Plus size={17}/> New appointment</Link>:undefined}/>
  {error&&<div className="notice" role="alert"><AlertCircle size={17}/>{error}</div>}
  {cards.length>0&&<div className="stats-grid">{cards.map(([label,value,Icon,sub,to],index)=><motion.div key={label} initial={{opacity:0,y:15}} animate={{opacity:1,y:0}} transition={{delay:index*.08}}><Link to={to} className="stat-card glass hover-card" aria-label={`${label}: ${value}. Open records.`}><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={19}/></div></div><strong>{value}</strong><small>{sub}</small></Link></motion.div>)}</div>}
  {canViewAppointments?<div className="dashboard-grid">
   <div className="panel glass"><div className="panel-head"><div><h3>Appointment activity</h3><p>Appointments scheduled during this week</p></div><span className="tag">This week</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={visibleChartData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5eeee"/><XAxis dataKey="day" axisLine={false} tickLine={false}/><YAxis allowDecimals={false} axisLine={false} tickLine={false}/><Tooltip/><Bar dataKey="visits" name="Appointments" fill="#20a6a3" radius={[7,7,0,0]}/></BarChart></ResponsiveContainer></div></div>
   <div className="panel glass"><div className="panel-head"><div><h3>Upcoming appointments</h3><p>Next scheduled visits</p></div><Link to="/app/appointments" className="text-link">View all <ArrowUpRight size={15}/></Link></div>{visibleRecent.length?visibleRecent.map(appointment=><div className="activity-row" key={appointment.id}><div className="activity-icon"><Clock3 size={17}/></div><div><b>{appointment.patients?.[0]?.full_name||'Patient'}</b><span>{new Date(appointment.starts_at).toLocaleString()}</span></div><span className="status">{appointment.created_by&&appointment.status==='scheduled'?'Request pending':appointment.status}</span></div>):<div className="empty-state"><CalendarDays size={25}/><b>{dashboardReady?'No upcoming appointments':'Loading appointments…'}</b><span>{dashboardReady?'New bookings will appear here.':'Your clinic data is being refreshed.'}</span></div>}</div>
  </div>:<div className="panel glass"><div className="panel-head"><div><h3>Your workspace</h3><p>Open the clinic records available for your role.</p></div></div><div className="activity-list">{quickLinks.filter(([section])=>canAccessWorkspaceSection(role,section)).map(([section,to,label])=><Link className="activity-row" key={section} to={to}><div className="activity-icon"><ArrowUpRight size={17}/></div><div><b>{label}</b><span>Open {label.toLowerCase()}</span></div></Link>)}</div></div>}
 </>
}
