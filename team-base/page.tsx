/**
 * /team — The Office (Employee Dashboard)
 *
 * Protected server component that fetches user data and renders
 * the isometric office floor with React Flow.
 */

import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { OfficeFloor } from './office-floor';

export default async function TeamPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect('/');
  }

  const instances = await prisma.instance.findMany({
    where: { userId: session.userId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, createdAt: true },
  });

  return (
    <OfficeFloor
      instances={instances.map((i) => ({
        id: i.id,
        status: i.status,
        createdAt: i.createdAt.toISOString(),
      }))}
      phoneNumber={session.phoneNumber}
    />
  );
}
