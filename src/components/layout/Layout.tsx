import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sidebar } from './Sidebar';
import { NotificationContainer } from '../notifications';
import { UserProfileButton } from './UserProfileButton';
import { useTheme } from '../../context/ThemeContext';
import { Moon, Sparkles, ChevronDown, Sun, Menu, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import './mobile-navigation.css';

interface LayoutProps {
  children: React.ReactNode;
}

const themeOptions = [
  { value: 'light', label: 'Açık', icon: Sun },
  { value: 'dark', label: 'Karanlık', icon: Moon },
  { value: 'blueMor', label: 'Mor', icon: Sparkles },
  { value: 'iceBlue', label: 'Buz Mavisi', icon: Sun },
] as const;

export const ThemeSwitcher: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentOption = themeOptions.find(opt => opt.value === theme);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={dropdownRef} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors"
      >
        {currentOption && <currentOption.icon className="h-4 w-4" />}
        <span>{currentOption?.label}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute right-0 top-full mt-2 w-40 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-1 shadow-xl z-50"
          >
            {themeOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  onClick={() => {
                    setTheme(option.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
                    theme === option.value
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {option.label}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MOBILE_QUERY='(max-width: 1023px)';
function useMobileNavigation(){
 const [mobile,setMobile]=useState(()=>typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia(MOBILE_QUERY).matches);
 useEffect(()=>{const media=window.matchMedia(MOBILE_QUERY);const sync=()=>setMobile(media.matches);sync();media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync)},[]);
 return mobile;
}
export const Layout: React.FC<LayoutProps> = ({ children }) => {
 const [collapsed,setCollapsed]=useState(false);
 const [drawerOpen,setDrawerOpen]=useState(false);
 const mobile=useMobileNavigation();
 const location=useLocation();
 const drawer=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const previousRoute=useRef(location.key);
 useEffect(()=>{if(previousRoute.current!==location.key){previousRoute.current=location.key;setDrawerOpen(false)}},[location.key]);
 useEffect(()=>{if(!mobile)setDrawerOpen(false)},[mobile]);
 useEffect(()=>{
   const el=drawer.current;if(!mobile||!drawerOpen||!el)return;
   if(!el.open)el.showModal();
   const previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
   return()=>{if(el.open)el.close();document.body.style.overflow=previousOverflow;trigger.current?.focus({preventScroll:true})};
 },[mobile,drawerOpen]);
 const closeDrawer=()=>setDrawerOpen(false);
 return (
   <div className="min-h-screen flex" style={{backgroundColor:'var(--bg-primary)'}}>
     {!mobile&&<div className="hidden shrink-0 lg:block"><Sidebar collapsed={collapsed} onToggle={()=>setCollapsed(v=>!v)}/></div>}
     {mobile&&drawerOpen&&<dialog id="mobile-navigation" ref={drawer} aria-label="Ana menü" className="zentra-mobile-drawer" onCancel={e=>{e.preventDefault();closeDrawer()}} onClick={e=>{if(e.target===e.currentTarget){closeDrawer();return}if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&(e.target as Element).closest('a[href]'))closeDrawer()}}>
       <div className="zentra-mobile-drawer-header"><span className="text-xs font-medium text-[var(--text-secondary)]">Menü</span><button type="button" autoFocus aria-label="Menüyü kapat" onClick={closeDrawer} className="grid h-10 w-10 place-items-center rounded-lg border border-[var(--border-color)] hover:bg-[var(--bg-tertiary)]"><X className="h-5 w-5"/></button></div>
       <Sidebar collapsed={false} onToggle={closeDrawer}/>
     </dialog>}
     <div className="flex-1 min-w-0 relative overflow-hidden">
       <div className="fixed inset-0 mesh-gradient pointer-events-none"/>
       <header className="relative flex min-h-16 items-center justify-end gap-2 border-b px-3 sm:gap-4 sm:px-6" style={{borderColor:'var(--border-color)'}}>
         {mobile&&<button ref={trigger} type="button" aria-label="Menüyü aç" aria-expanded={drawerOpen} aria-controls="mobile-navigation" onClick={()=>setDrawerOpen(true)} className="mr-auto grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]"><Menu className="h-5 w-5"/></button>}
         <ThemeSwitcher/>
         <NotificationContainer/>
         <UserProfileButton/>
       </header>
       <main className="relative min-w-0 h-full overflow-auto">{children}</main>
     </div>
   </div>
 );
};
