'use client';
import { use } from 'react';
import { Join } from '@/components/views/Today';

export default function Page({ params }) { const { code } = use(params); return <Join codeArg={code.toUpperCase()} />; }
