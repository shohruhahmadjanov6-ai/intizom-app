'use client';
import { use } from 'react';
import { useRole } from '@/components/session';
import { TeacherLesson } from '@/components/views/Lessons';
export default function Page({ params }) { const { id } = use(params); return useRole('teacher', '/onlayn') ? <TeacherLesson key={id} id={id} /> : null; }
