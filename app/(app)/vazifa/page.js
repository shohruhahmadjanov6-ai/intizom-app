'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRole } from '@/components/session';
import { NewTask } from '@/components/views/Teacher';
function Inner() { const sp = useSearchParams(); return useRole('teacher', '/') ? <NewTask pre={sp.get('g')} /> : null; }
export default function Page() { return <Suspense fallback={null}><Inner /></Suspense>; }
