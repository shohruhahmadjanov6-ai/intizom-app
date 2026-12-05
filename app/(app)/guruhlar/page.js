'use client';
import { useRole } from '@/components/session';
import { Groups } from '@/components/views/Teacher';
export default function Page() { return useRole('teacher', '/') ? <Groups /> : null; }
