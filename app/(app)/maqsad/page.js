'use client';
import { useRole } from '@/components/session';
import { GoalPage } from '@/components/views/Goal';

export default function Page() { return useRole('student', '/xabarlar') ? <GoalPage /> : null; }
