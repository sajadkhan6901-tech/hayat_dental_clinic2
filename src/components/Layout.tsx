import {ReactNode,useEffect,useMemo,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft,Bell,Search,Menu} from 'lucide-react'
import Sidebar,{workspaceLinks} from './Sidebar'
import {useAuth} from '../contexts/AuthContext'
import {Link} from 'react-router-dom'
import SignOutButton from './SignOutButton'

export default function Layout({children}:{children:ReactNode}){
 const {user}=useAuth()
 const navigate=useNavigate()
 const [mobileOpen,setMobileOpen]=useState(true)
 const [searchOpen,setSearchOpen]=useState(false)
 const [query,setQuery]=useState('')
 const results=useMemo(()=>workspaceLinks.filter(([,label])=>label.toLowerCase().includes(query.toLowerCase())),[query])
 useEffect(()=>{
  function handleShortcut(event:KeyboardEvent){
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
    event.preventDefault()
    setSearchOpen(true)
   }
   if(event.key==='Escape')setSearchOpen(false)
  }
  window.addEventListener('keydown',handleShortcut)
  return()=>window.removeEventListener('keydown',handleShortcut)
 },[])

 function go(to:string){
  navigate(to)
  setSearchOpen(false)
  setQuery('')
 }

 return <div className="app-shell">
  <Sidebar mobileOpen={mobileOpen} onNavigate={()=>setMobileOpen(false)}/>
  <main className="main-area">
   <header className="topbar glass">
    <button className="mobile-brand" aria-label="Toggle navigation" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(value=>!value)}><Menu/> Menu</button>
    <div className="crumb"><span>Clinic workspace</span><b> / </b> Management</div>
    <div className="top-actions">
     <div className="workspace-search">
      {searchOpen?<div className="search-pill active-search"><Search size={16}/><input aria-label="Search clinic sections" autoFocus placeholder="Search clinic sections" value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Escape')setSearchOpen(false);if(event.key==='Enter'&&results[0])go(results[0][0])}}/><button className="search-close" onClick={()=>{setSearchOpen(false);setQuery('')}} aria-label="Close search">×</button></div>:<button className="search-pill" onClick={()=>setSearchOpen(true)}><Search size={16}/><span>Search workspace</span><kbd>Ctrl K</kbd></button>}
      {searchOpen&&<div className="search-results">{results.length?results.map(([to,label])=><button key={to} onClick={()=>go(to)}>{label}</button>):<span>No matching sections</span>}</div>}
     </div>
     <Link className="clinic-home-link" to="/" aria-label="Back to clinic website" title="Back to clinic website"><ArrowLeft size={16}/><span>Clinic website</span></Link>
     <button className="icon-btn" aria-label="View appointments" title="View appointments" onClick={()=>go('/app/appointments')}><Bell size={18}/></button>
     <SignOutButton/>
     <div className="user-pill"><div className="avatar">{(user?.email?.[0]||'A').toUpperCase()}</div><span>{user?.email||'Clinic user'}</span></div>
    </div>
   </header>
   <section className="page-content">{children}</section>
  </main>
 </div>
}
