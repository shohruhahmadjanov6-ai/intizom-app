'use client';
import { use } from 'react';
import { Chat } from '@/components/views/Chat';
export default function Page({ params }) { const { id } = use(params); return <Chat key={id} otherId={id} />; }
