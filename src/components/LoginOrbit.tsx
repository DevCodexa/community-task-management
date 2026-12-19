import {useEffect,useRef} from 'react';
import {Shield, Zap, CalendarDays, ListChecks, Users, Code2} from 'lucide-react';
import './login-orbit.css';
const nodes=[Shield,ListChecks,Users,CalendarDays,Code2,Zap];
export function LoginOrbit({networkOnly=false}:{networkOnly?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const el=canvas.current;if(!el)return;const ctx=el.getContext('2d');if(!ctx)return;
 const media=window.matchMedia('(prefers-reduced-motion: reduce)');let w=0,h=0,frame=0;let mouse:{x:number;y:number}|null=null;
 const points=Array.from({length:54},(_,i)=>({x:((i*73+19)%101)/101,y:((i*47+33)%97)/97,phase:i*.53}));
 function resize(){const r=el!.getBoundingClientRect();w=r.width;h=r.height;const scale=Math.min(devicePixelRatio||1,2);el!.width=Math.round(w*scale);el!.height=Math.round(h*scale);ctx!.setTransform(scale,0,0,scale,0,0);if(media.matches)draw(0)}
 function draw(t:number){if(!ctx)return;ctx.clearRect(0,0,w,h);const time=media.matches?0:t*.00035;const p=points.map(n=>({x:n.x*w+Math.sin(time+n.phase)*10,y:n.y*h+Math.cos(time+n.phase)*10}));for(let i=0;i<p.length;i++){for(let j=i+1;j<p.length;j++){const d=Math.hypot(p[i].x-p[j].x,p[i].y-p[j].y);if(d<105){ctx.strokeStyle='rgba(116,192,252,'+(.11*(1-d/105))+')';ctx.beginPath();ctx.moveTo(p[i].x,p[i].y);ctx.lineTo(p[j].x,p[j].y);ctx.stroke()}}ctx.fillStyle='rgba(116,192,252,.28)';ctx.beginPath();ctx.arc(p[i].x,p[i].y,1.6,0,Math.PI*2);ctx.fill();if(mouse&&!media.matches){const d=Math.hypot(p[i].x-mouse.x,p[i].y-mouse.y);if(d<150){ctx.strokeStyle='rgba(116,192,252,'+(.45*(1-d/150))+')';ctx.beginPath();ctx.moveTo(p[i].x,p[i].y);ctx.lineTo(mouse.x,mouse.y);ctx.stroke()}}}}
 function loop(t:number){draw(t);frame=requestAnimationFrame(loop)}
 function start(){cancelAnimationFrame(frame);if(media.matches)draw(0);else frame=requestAnimationFrame(loop)}
 const move=(e:PointerEvent)=>{const r=el.getBoundingClientRect();mouse={x:e.clientX-r.left,y:e.clientY-r.top}};
 const leave=()=>{mouse=null};const parent=el.closest('.ttc-login-panel')??el.parentElement!;parent.addEventListener('pointermove',move as EventListener);parent.addEventListener('pointerleave',leave);const observer=new ResizeObserver(resize);observer.observe(el);resize();start();media.addEventListener('change',start);return()=>{cancelAnimationFrame(frame);observer.disconnect();media.removeEventListener('change',start);parent.removeEventListener('pointermove',move as EventListener);parent.removeEventListener('pointerleave',leave)}
 },[]);
 return <div className={"ttc-login-orbit-stage"+(networkOnly?" ttc-login-network-only":"")} aria-hidden="true"><canvas ref={canvas} className="ttc-login-network"/>{!networkOnly&&<div className="ttc-login-orbit"><div className="ttc-login-ring"/><div className="ttc-login-ring inner"/><div className="ttc-login-orbit-center glass-card"><img src="/branding/ttc-logo.png" alt="" className="h-16 w-32 object-contain"/><h3 className="mt-3 text-center text-base font-semibold text-silver-100">Turkish Tech Community</h3><p className="mt-2 text-xs text-silver-400">Bir topluluktan daha fazlası.</p></div><div className="ttc-login-orbit-track">{nodes.map((Icon,i)=><div key={i} className="ttc-login-satellite" style={{transform:'rotate('+i*60+'deg) translateX(var(--orbit-radius)) rotate('+(-i*60)+'deg)'}}><div className="ttc-login-satellite-inner"><Icon className="h-5 w-5"/></div></div>)}</div></div>}</div>
}
