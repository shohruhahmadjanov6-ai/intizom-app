'use client';
import { use } from 'react';
import { Challenge } from '@/components/views/Grow';
export default function Page({ params }) { const { id } = use(params); return <Challenge key={id} id={id} />; }
