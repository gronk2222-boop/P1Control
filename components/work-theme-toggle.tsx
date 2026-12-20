'use client';
import {useEffect,useState} from 'react';
import {Moon,Sun} from 'lucide-react';

type Theme='light'|'dark';
const key='p1-work-theme';

export default function WorkThemeToggle(){
 const [theme,setTheme]=useState<Theme>('light');
 useEffect(()=>{
  let saved:Theme|null=null;
  try{
   const value=localStorage.getItem(key);
   if(value==='dark'||value==='light')saved=value;
  }catch{/* The toggle still works when storage is disabled. */}
  const selected=saved??(document.documentElement.dataset.p1Theme==='dark'?'dark':'light');
  setTheme(selected);
  if(saved)document.documentElement.dataset.p1Theme=saved;
 },[]);
 const next=theme==='dark'?'light':'dark';
 const label=next==='dark'?'Включить тёмную тему':'Включить светлую тему';
 function change(){
  document.documentElement.dataset.p1Theme=next;
  setTheme(next);
  try{localStorage.setItem(key,next)}catch{/* Keep the current choice for this page. */}
 }
 return <button type="button" className="p1-icon p1-theme-toggle" aria-label={label} title={label} onClick={change}>
  {theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}
 </button>;
}
