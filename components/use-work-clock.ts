'use client';
import {useEffect,useState} from 'react';

// Refresh deadlines even when no orders change while the dashboard is open.
export function useWorkClock(){
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  const tick=()=>setNow(Date.now());
  const timer=window.setInterval(tick,30000);
  document.addEventListener('visibilitychange',tick);
  return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',tick)};
 },[]);
 return now;
}
