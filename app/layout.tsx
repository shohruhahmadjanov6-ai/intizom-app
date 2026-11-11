import './globals.css';import type {Metadata} from 'next';
export const metadata:Metadata={title:'INTIZOM — Hayotingni boshqar',description:'Odatlar, vazifalar va moliyangizni bir joyda boshqaring'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="uz"><body>{children}</body></html>}
