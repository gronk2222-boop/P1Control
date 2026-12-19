import type {Metadata,Viewport} from 'next';
import './globals.css';
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#122430',viewportFit:'cover',interactiveWidget:'resizes-content'};
export const metadata:Metadata={title:'P1 CONTROL · Производство №1',description:'P1 CONTROL — рабочий кабинет Производства №1. Клиенты, объекты, документы, задачи и команда.',manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:'P1 CONTROL',statusBarStyle:'default'},robots:{index:false,follow:false},icons:{icon:'/favicon.svg',apple:'/p1-icon-192.png'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="ru"><body>{children}</body></html>}

