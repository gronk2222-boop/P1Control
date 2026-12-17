import {notFound} from 'next/navigation';
import DemoHome from '../../components/demo-home';
export const dynamic='force-dynamic';
export default function Demo(){if(process.env.NODE_ENV!=='development')notFound();return <DemoHome/>;}
