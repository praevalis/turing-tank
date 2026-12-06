import type { Metadata } from 'next';

import { SessionRoom } from '@/features/session/components/SessionRoom';

export const metadata: Metadata = {
    description: 'Prepare your pitch before facing the investor panel.',
    title: 'Prepare your pitch | Turing Tank',
};

interface SessionPageProps {
    params: Promise<{ sessionId: string }>;
}

export default async function SessionPage({ params }: SessionPageProps) {
    const { sessionId } = await params;
    return <SessionRoom sessionId={sessionId} />;
}
