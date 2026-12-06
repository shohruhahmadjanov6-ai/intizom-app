'use client';
import { useRole } from '@/components/session';
import { GoalWizard } from '@/components/views/Goal';

export default function Page() { return useRole('student', '/xabarlar') ? <GoalWizard /> : null; }
