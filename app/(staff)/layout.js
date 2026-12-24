import StaffShell from '@/components/StaffShell';

// one shell for all manager and owner tabs, so switching between them never reloads it
export default function StaffLayout({ children }) {
  return <StaffShell>{children}</StaffShell>;
}
