'use client';
import { useEffect } from 'react';
import { useSession } from '@/components/session';
import { Profile } from '@/components/views/Rating';
export default function Page() { const { refresh } = useSession(); useEffect(() => { refresh().catch(() => {}); }, [refresh]); return <Profile />; }
