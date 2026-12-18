import {motion} from 'framer-motion'
import {ArrowRight,CalendarCheck,ShieldCheck,Sparkles,HeartPulse} from 'lucide-react'
import {Link} from 'react-router-dom'
import ClinicBrand from '../components/ClinicBrand'

const services=[
 ['🪥','Preventive care','Cleanings, checkups and oral hygiene guidance.'],
 ['✦','Restorative dentistry','Fillings, crowns and restoring damaged teeth.'],
 ['♡','Cosmetic dentistry','Options to help you feel confident in your smile.'],
 ['◉','Root canal care','Treatment to address infection and preserve teeth.'],
]

export default function Marketing(){
 return <div className="marketing">
  <nav className="marketing-nav glass">
   <Link to="/" className="brand-link" aria-label="Hayat Dental Clinic home"><ClinicBrand/></Link>
   <div className="marketing-links"><a href="#services">Services</a><a href="#about">About</a><a href="#contact">Contact</a></div>
   <div className="marketing-nav-actions">
    <Link className="secondary-btn small-btn" to="/create-account">Create account</Link>
    <Link className="primary-btn small-btn" to="/login">Sign in <ArrowRight size={15}/></Link>
   </div>
  </nav>
  <section className="hero">
   <div className="hero-bg-shape shape-one"/>
   <div className="hero-bg-shape shape-two"/>
   <div className="hero-copy">
    <div className="eyebrow"><span className="live-dot"/> YOUR SMILE, OUR PRIORITY</div>
    <h1>Confidence begins<br/>with a <em>healthy smile.</em></h1>
    <p>Personalised dental care in a calm, welcoming environment. Discover a better way to care for your smile.</p>
    <div className="hero-actions">
     <Link to="/appointment" className="primary-btn">Book an appointment <ArrowRight size={17}/></Link>
     <a href="#services" className="secondary-btn">Explore services</a>
    </div>
    <p className="team-access-link">Clinic team? <Link to="/login">Staff & admin sign in</Link><span> · </span><Link to="/staff-access">Request staff access</Link></p>
    <div className="hero-proof"><div className="proof-icon"><ShieldCheck/></div><div><b>Care you can trust</b><span>Professional, patient-first dentistry</span></div></div>
   </div>
   <div className="hero-art">
    <div className="hero-orbit orbit-a"/>
    <div className="hero-orbit orbit-b"/>
    <motion.div className="tooth-3d" animate={{y:[0,-15,0],rotate:[-4,3,-4]}} transition={{duration:6,repeat:Infinity,ease:'easeInOut'}}>🦷</motion.div>
    <motion.div className="float-card card-top" animate={{y:[0,-8,0]}} transition={{duration:4,repeat:Infinity}}><Sparkles size={16}/> Gentle, modern care</motion.div>
    <motion.div className="float-card card-bottom" animate={{y:[0,9,0]}} transition={{duration:5,repeat:Infinity}}><CalendarCheck size={17}/> Appointments made simple</motion.div>
    <div className="glass-orb orb-small"/>
    <div className="glass-orb orb-large"/>
   </div>
  </section>
  <section className="trust-strip">
   <div><b>Patient-first</b><span>Every smile matters</span></div>
   <div><b>Modern approach</b><span>Thoughtful dental care</span></div>
   <div><b>Comfort focused</b><span>A welcoming experience</span></div>
  </section>
  <section className="marketing-section" id="services">
   <div className="eyebrow">OUR SERVICES</div>
   <h2>Care for every kind of smile.</h2>
   <p className="section-lead">Explore common dental services. Your dentist can help determine the right treatment for your needs.</p>
   <div className="service-grid">{services.map(([icon,title,description])=><div className="service-card glass" key={title}><div className="service-icon">{icon}</div><h3>{title}</h3><p>{description}</p></div>)}</div>
  </section>
  <section className="about-band" id="about">
   <div className="about-symbol"><HeartPulse size={52}/></div>
   <div><div className="eyebrow">THE HAYAT EXPERIENCE</div><h2>Dental care, centred around you.</h2><p>We believe a positive dental visit starts with listening, clear communication and a comfortable environment. Contact the clinic to learn about services and availability.</p></div>
  </section>
  <footer id="contact">
   <ClinicBrand/>
   <div><b>Contact the clinic</b><p>Ask the clinic administrator to configure verified address, phone and email details.</p></div>
   <Link to="/appointment" className="secondary-btn">Book an appointment <ArrowRight size={15}/></Link>
   <small>© {new Date().getFullYear()} Hayat Dental Clinic</small>
  </footer>
 </div>
}
