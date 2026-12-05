import crypto from 'node:crypto';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import Admin from '@/components/admin/Admin';
import { adminPathOk } from '@/lib/server/api.mjs';
import './admin.css';

export const metadata = { title: 'Boshqaruv' };
export const dynamic = 'force-dynamic';

// Faqat proxy maxfiy manzildan yo'naltirgan so'rov kalit bilan keladi; to'g'ridan /kp ochilsa 404
export default async function AdminPage() {
  const h = await headers();
  const secret = process.env.ADMIN_CODE || process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
  const key = crypto.createHash('sha256').update('kp:' + secret).digest('hex');
  if (!secret || h.get('x-iz-admin') !== key) notFound();
  if (!(await adminPathOk(h.get('x-iz-admin-path') || ''))) notFound();
  return <div id="kp"><Admin /></div>;
}
