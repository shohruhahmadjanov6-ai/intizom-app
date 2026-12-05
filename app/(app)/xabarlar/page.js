'use client';
import { useRole } from '@/components/session';
import { Inbox } from '@/components/views/Teacher';
export default function Page() { return useRole('teacher', '/') ? <Inbox /> : null; }
