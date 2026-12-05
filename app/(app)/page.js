'use client';
import { useRole } from '@/components/session';
import { Today } from '@/components/views/Today';

export default function Page() { return useRole('student', '/xabarlar') ? <Today /> : null; }
