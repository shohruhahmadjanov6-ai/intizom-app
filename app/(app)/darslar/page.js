'use client';
import { useRole } from '@/components/session';
import { TeacherLessons } from '@/components/views/Lessons';
export default function Page() { return useRole('teacher', '/onlayn') ? <TeacherLessons /> : null; }
