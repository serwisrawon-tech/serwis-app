'use client';
import { MeProvider } from '@/components/Me';

// screen shown to the client: staff login required, but no staff menu
export default function ClientViewLayout({ children }) {
  return <MeProvider roles={['owner', 'manager']}>{children}</MeProvider>;
}
