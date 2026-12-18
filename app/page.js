import { redirect } from 'next/navigation';
import { serverClient, adminClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

// sends each person to their own part of the app
export default async function Home() {
  const supabase = await serverClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const { count } = await adminClient().from('profiles').select('id', { count: 'exact', head: true });
    redirect(count === 0 ? '/setup' : '/login');
  }
  const { data: me } = await supabase.from('profiles').select('role, active').eq('id', user.id).maybeSingle();
  if (!me || !me.active) redirect('/login');
  redirect(me.role === 'tech' ? '/t' : me.role === 'owner' ? '/o' : '/m');
}
