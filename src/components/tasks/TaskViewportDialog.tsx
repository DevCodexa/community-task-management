import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './task-dialog-theme.css';

export function TaskViewportDialog({label,onClose,children}:{label:string;onClose:()=>void;children:React.ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const oldOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    dialog.showModal();
    return ()=>{
      if(dialog.open)dialog.close();
      document.body.style.overflow=oldOverflow;
      if(previous?.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  return createPortal(
    <dialog ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();onClose();}}
      className="task-dialog fixed inset-0 z-[70] m-0 h-[100dvh] w-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-[var(--text-primary)] backdrop:bg-black/70">
      <div className="relative flex h-full min-h-0 items-center justify-center overflow-hidden p-2 sm:p-4">
        <div className="absolute inset-0" aria-hidden="true" onClick={onClose}/>
        {children}
      </div>
    </dialog>,document.body);
}
