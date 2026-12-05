'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/session';

// Taklif havolasi: kirgan foydalanuvchini bosh sahifaga qaytaradi (kod ro'yxatdan o'tishda ishlatiladi)
export default function Page() { const { me } = useSession(); const r = useRouter(); useEffect(() => { r.replace(me.user.role === 'teacher' ? '/xabarlar' : '/'); }, [me, r]); return null; }
