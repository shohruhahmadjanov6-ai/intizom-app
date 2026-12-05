import crypto from 'node:crypto';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import Admin from '@/components/admin/Admin';
import './admin.css';

export const metadata = { title: 'Boshqaruv' };

// Faqat proxy maxfiy manzildan yo'naltirgan so'rov kalit bilan keladi; to'g'ridan /kp ochilsa 404
export default async function AdminPage() {
  const h = await headers();
  const key = crypto.createHash('sha256').update('kp:' + (process.env.ADMIN_CODE || '')).digest('hex');
  if (!process.env.ADMIN_CODE || h.get('x-iz-admin') !== key) notFound();
  return <div id="kp"><Admin /></div>;
}
