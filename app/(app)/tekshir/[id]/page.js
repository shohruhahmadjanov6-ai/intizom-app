'use client';
import { use } from 'react';
import { useRole } from '@/components/session';
import { Review } from '@/components/views/Review';
export default function Page({ params }) { const { id } = use(params); return useRole('teacher', '/') ? <Review key={id} id={id} /> : null; }
