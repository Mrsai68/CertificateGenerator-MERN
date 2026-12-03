import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Activity, Award, Building2, ChevronRight, FileCheck2, FileText, LayoutDashboard, LogOut, Menu, Moon, ShieldAlert, ShieldCheck, Sun, Users, X } from 'lucide-react';
import { useAuth } from '../context/useAuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import INSTITUTION_CONFIG from '../config/institutionConfig.js';
import api from '../api/axios.js';

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [studentName, setStudentName] = useState('');

  useEffect(() => {
    if (user?.role === 'ROLE_STUDENT') {
      api.get('/api/v1/student/profile').then(({ data }) => setStudentName(data?.fullName || '')).catch(() => {});
    }
  }, [user]);

  const role = user?.role || '';
  const admin = role === 'ROLE_ADMIN';
  const hod = role === 'ROLE_HOD';
  const title = admin ? 'Administration' : hod ? 'HOD Workspace' : 'Student Workspace';
  const name = role === 'ROLE_STUDENT' ? (studentName || user?.fullName || user?.username || 'Student') : admin ? 'Super Admin' : (user?.username || 'Department HOD');
  const initials = name.trim().split(/\\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase();
  const standalone = !user || ['/', '/login', '/register', '/forgot-password'].includes(location.pathname) || location.pathname.startsWith('/verify/');
  const items = [
    { label: 'Overview', path: admin ? '/admin' : hod ? '/hod' : '/student-dashboard', icon: LayoutDashboard, show: true },
    { label: 'Student workspace', path: '/student-dashboard', icon: FileText, show: role === 'ROLE_STUDENT' },
    { label: 'Approval queue', path: '/hod', icon: FileCheck2, show: hod || admin },
    { label: 'Admin console', path: '/admin', icon: ShieldAlert, show: admin },
    { label: 'Portal home', path: '/', icon: Building2, show: true }
  ];
  if (standalone) return <>{children}</>;

  const signOut = () => { logout(); navigate('/login'); };
  return (
    <div className={`cv-app-shell cv-role-${admin ? 'admin' : hod ? 'hod' : 'student'}`}>
      {sidebarOpen && <button className="cv-sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`cv-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="cv-sidebar-brand">
          <Link to="/" className="cv-brand-lockup"><span className="cv-brand-symbol"><ShieldCheck size={22}/></span><span><b>CertiVerse</b><small>SECURE • VERIFY • TRUST</small></span></Link>
          <button className="cv-icon-button cv-mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={19}/></button>
        </div>
        <div className="cv-sidebar-label">YOUR WORKSPACE</div>
        <div className="cv-user-card"><div className="cv-avatar">{initials || 'U'}</div><div className="cv-user-meta"><b>{name}</b><span>{admin ? 'Platform administrator' : hod ? (user?.department ? user.department + ' • HOD' : 'Department HOD') : 'Student account'}</span></div><span className="cv-online-dot"/></div>
        <nav className="cv-side-nav">
          {items.filter(item => item.show).map(({label,path,icon:Icon}) => {
            const active = path === '/admin' || path === '/hod' || path === '/student-dashboard' ? location.pathname === path : location.pathname === path;
            return <Link key={path} to={path} onClick={() => setSidebarOpen(false)} className={`cv-side-link ${active ? 'active' : ''}`}><Icon size={18}/><span>{label}</span>{active && <ChevronRight size={15}/>}</Link>;
          })}
        </nav>
        <div className="cv-sidebar-bottom">
          <div className="cv-security-note"><span><Activity size={15}/> SYSTEM STATUS</span><b><i/> All services operational</b></div>
          <button className="cv-theme-switch" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}<span>{theme === 'dark' ? 'Light appearance' : 'Dark appearance'}</span><span className="cv-switch-track"><i/></span></button>
          <button className="cv-signout" onClick={signOut}><LogOut size={17}/> Sign out</button>
          <div className="cv-sidebar-foot">© {new Date().getFullYear()} CertiVerse<br/>Institutional certificate platform</div>
        </div>
      </aside>
      <section className="cv-main-column">
        <header className="cv-topbar">
          <div className="cv-topbar-left"><button className="cv-icon-button cv-menu-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20}/></button><div><div className="cv-breadcrumb">CERTIVERSE <span>/</span> {title.toUpperCase()}</div><h1>{title}</h1></div></div>
          <div className="cv-topbar-right"><div className="cv-institution-tag"><Building2 size={15}/><span>{INSTITUTION_CONFIG.collegeShortName || 'Institution'} <small>OFFICIAL PORTAL</small></span></div><div className="cv-top-avatar">{initials || 'U'}</div></div>
        </header>
        <main className="cv-dashboard-content">{children}</main>
      </section>
    </div>
  );
}
