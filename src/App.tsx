import {Routes,Route,Navigate} from 'react-router-dom'
import {AuthProvider} from './contexts/AuthContext'
import Protected from './components/Protected'
import Layout from './components/Layout'
import Login from './pages/Login'
import CreateAccount from './pages/CreateAccount'
import AppointmentBooking from './pages/AppointmentBooking'
import StaffAccessRequest from './pages/StaffAccessRequest'
import StaffAccessReview from './pages/StaffAccessReview'
import OwnerAccessPending from './pages/OwnerAccessPending'
import Marketing from './pages/Marketing'
import Dashboard from './pages/Dashboard'
import CrudPage from './pages/CrudPage'
import {ReactNode} from 'react'
import {useAuth} from './contexts/AuthContext'
import {canAccessWorkspaceSection,WorkspaceSection} from './lib/access'
function WorkspaceAccess({section,children}:{section:WorkspaceSection;children:ReactNode}){const {role}=useAuth();return canAccessWorkspaceSection(role,section)?<>{children}</>:<Navigate to="/app" replace/>}
function Workspace(){return <Protected><Layout><Routes><Route index element={<Dashboard/>}/><Route path="patients" element={<WorkspaceAccess section="patients"><CrudPage kind="patients"/></WorkspaceAccess>}/><Route path="appointments" element={<WorkspaceAccess section="appointments"><CrudPage kind="appointments"/></WorkspaceAccess>}/><Route path="invoices" element={<WorkspaceAccess section="invoices"><CrudPage kind="invoices"/></WorkspaceAccess>}/><Route path="staff" element={<WorkspaceAccess section="staff"><CrudPage kind="staff"/></WorkspaceAccess>}/><Route path="inventory" element={<WorkspaceAccess section="inventory"><CrudPage kind="inventory"/></WorkspaceAccess>}/><Route path="treatments" element={<WorkspaceAccess section="treatments"><CrudPage kind="treatments"/></WorkspaceAccess>}/><Route path="reports" element={<WorkspaceAccess section="reports"><CrudPage kind="reports"/></WorkspaceAccess>}/><Route path="settings" element={<WorkspaceAccess section="settings"><CrudPage kind="settings"/></WorkspaceAccess>}/><Route path="staff-access-requests" element={<StaffAccessReview/>}/><Route path="*" element={<Navigate to="/app" replace/>}/></Routes></Layout></Protected>}
export default function App(){return <AuthProvider><Routes><Route path="/" element={<Marketing/>}/><Route path="/login" element={<Login/>}/><Route path="/create-account" element={<CreateAccount/>}/><Route path="/appointment" element={<AppointmentBooking/>}/><Route path="/staff-access" element={<StaffAccessRequest/>}/><Route path="/owner-access" element={<OwnerAccessPending/>}/><Route path="/app/*" element={<Workspace/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></AuthProvider>}
