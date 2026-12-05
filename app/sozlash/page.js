import { notFound } from 'next/navigation';
import { setupNeeded } from '@/lib/server/api.mjs';
import Setup from './Setup';
import '../kp/admin.css';

export const metadata = { title: 'Birinchi sozlash' };
export const dynamic = 'force-dynamic';

// Bir martalik: admin o'rnatilgach bu sahifa butunlay yopiladi (404)
export default async function SetupPage() {
  if (!(await setupNeeded())) notFound();
  return <div id="kp"><Setup /></div>;
}
