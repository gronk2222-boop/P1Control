'use client';
import {telegramApp} from '../lib/work-startup';
import {viewportState} from '../lib/mobile-viewport';
import {useEffect} from 'react';
/** Follow the actual WebView/keyboard size; do not lock zoom or request fullscreen. */
export default function useMobileViewport(){
 useEffect(()=>{
  const root=document.documentElement,v=window.visualViewport,tg=telegramApp();
  let viewport={width:window.innerWidth,baseline:v?.height??window.innerHeight},frame=0;
  const editable=()=>{const el=document.activeElement;return el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement&&!['checkbox','radio','file','button','submit','range','color'].includes(el.type)||el instanceof HTMLElement&&el.isContentEditable};
  const sync=()=>{
   const h=v?.height??window.innerHeight;
   const next=viewportState(viewport,window.innerWidth,h,editable());
   viewport=next;
   const {keyboard}=next;
   root.style.setProperty('--p1-viewport-height',Math.round(h)+'px');root.style.setProperty('--p1-viewport-top',Math.round(v?.offsetTop??0)+'px');root.toggleAttribute('data-p1-keyboard',keyboard);const safe=tg?.isFullscreen?Number(tg.safeAreaInset?.top??0)+Number(tg.contentSafeAreaInset?.top??0):0;root.style.setProperty('--p1-safe-top',Math.max(0,safe)+'px');};
  const focus=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(sync)};
  v?.addEventListener('resize',sync);v?.addEventListener('scroll',sync);window.addEventListener('resize',sync);document.addEventListener('focusin',focus);document.addEventListener('focusout',focus);
  const events=['safeAreaChanged','contentSafeAreaChanged','fullscreenChanged'];if(tg?.isVersionAtLeast?.('8.0'))for(const event of events)tg.onEvent?.(event,sync);sync();
  return()=>{cancelAnimationFrame(frame);v?.removeEventListener('resize',sync);v?.removeEventListener('scroll',sync);window.removeEventListener('resize',sync);document.removeEventListener('focusin',focus);document.removeEventListener('focusout',focus);if(tg?.isVersionAtLeast?.('8.0'))for(const event of events)tg.offEvent?.(event,sync);root.removeAttribute('data-p1-keyboard');for(const key of ['--p1-viewport-height','--p1-viewport-top','--p1-safe-top'])root.style.removeProperty(key)};
 },[]);
}
