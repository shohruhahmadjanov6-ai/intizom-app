'use client';
import { use } from 'react';
import { useRole } from '@/components/session';
import { Group } from '@/components/views/Teacher';
export default function Page({ params }) { const { id } = use(params); return useRole('teacher', '/') ? <Group key={id} id={id} /> : null; }
