'use client';
import { useRole } from '@/components/session';
import { TeacherCode } from '@/components/views/Today';

export default function Page() { return useRole('student', '/guruhlar') ? <TeacherCode /> : null; }
