import {NavLink} from 'react-router-dom'
import {CalendarDays,Users,Receipt,UserRoundCog,Boxes,ChartNoAxesCombined,Settings,LayoutDashboard,Stethoscope,ShieldCheck} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import ClinicBrand from './ClinicBrand'
import {canAccessWorkspaceSection,WorkspaceSection} from '../lib/access'
export const workspaceLinks=[['/app','Overview',LayoutDashboard],['/app/patients','Patients',Users],['/app/appointments','Appointments',CalendarDays],['/app/treatments','Treatments',Stethoscope],['/app/invoices','Billing & invoices',Receipt],['/app/staff','Staff',UserRoundCog],['/app/inventory','Inventory',Boxes],['/app/reports','Reports',ChartNoAxesCombined],['/app/settings','Settings',Settings]] as const
export default function Sidebar({mobileOpen,onNavigate}:{mobileOpen:boolean;onNavigate:()=>void}){
 const {role}=useAuth()
 return <aside className={`sidebar glass${mobileOpen?'':' mobile-collapsed'}`}>
  <ClinicBrand/>
  <div className="clinic-chip"><span className="live-dot"/> Clinic workspace</div>
  <nav>{workspaceLinks.filter(([to])=>to==='/app'||canAccessWorkspaceSection(role,to.replace('/app/','') as WorkspaceSection)).map(([to,label,Icon])=><NavLink key={to} to={to} end={to==='/app'} onClick={onNavigate}><Icon size={18}/><span>{label}</span></NavLink>)}{(role==='super_admin'||role==='clinic_admin')&&<NavLink to="/app/staff-access-requests" onClick={onNavigate}><ShieldCheck size={18}/><span>Staff requests</span></NavLink>}</nav>
  <div className="sidebar-foot">Care with confidence <span>© Hayat Dental</span></div>
 </aside>
}