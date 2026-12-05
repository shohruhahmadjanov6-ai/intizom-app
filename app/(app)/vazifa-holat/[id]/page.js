'use client';
import { use } from 'react';
import { useRole } from '@/components/session';
import { TaskStatus } from '@/components/views/Review';
export default function Page({ params }) { const { id } = use(params); return useRole('teacher', '/') ? <TaskStatus key={id} id={id} /> : null; }
