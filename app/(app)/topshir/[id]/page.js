'use client';
import { use } from 'react';
import Submit from '@/components/views/Submit';
export default function Page({ params }) { const { id } = use(params); return <Submit taskId={id} />; }
