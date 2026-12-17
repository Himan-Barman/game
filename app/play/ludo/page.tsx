import { Suspense } from 'react';
import PlayClient from './play-client';
export default function PlayPage() { return <Suspense fallback={<div className="loading-page">Loading Bro Play…</div>}><PlayClient/></Suspense>; }
