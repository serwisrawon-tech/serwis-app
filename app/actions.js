'use server';
import { serverClient, adminClient } from '@/lib/supabase-server';
import { DEPTS } from '@/lib/i18n';

const DOMAIN = 'serwis.app';
const clean = (u) => String(u || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');

async function requireOwner() {
  const supabase = await serverClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('forbidden');
  const { data } = await supabase.from('profiles').select('role, active').eq('id', user.id).maybeSingle();
  if (!data || data.role !== 'owner' || !data.active) throw new Error('forbidden');
  return user;
}

async function makeUser({ name, username, password, role, dept }) {
  const admin = adminClient();
  const u = clean(username);
  if (!u || !name) return { error: 'Podaj imię i login.' };
  if (String(password || '').length < 6) return { error: 'PIN lub hasło musi mieć co najmniej 6 znaków.' };
  const created = await admin.auth.admin.createUser({ email: `${u}@${DOMAIN}`, password, email_confirm: true });
  if (created.error) return { error: /already|exists|registered|duplicate/i.test(created.error.message) ? 'Taki login już istnieje.' : created.error.message };
  const ins = await admin.from('profiles').insert({
    id: created.data.user.id,
    full_name: name.trim(),
    username: u,
    role,
    dept: role === 'tech' ? dept : null,
    lang: role === 'tech' ? 'uz' : 'pl',
  });
  if (ins.error) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    return { error: ins.error.message };
  }
  return { ok: true, id: created.data.user.id };
}

// first start: create the owner account (only while nobody exists yet)
export async function createOwner(_prev, form) {
  const { count } = await adminClient().from('profiles').select('id', { count: 'exact', head: true });
  if (count > 0) return { error: 'Właściciel już istnieje. Zaloguj się.' };
  return makeUser({
    name: form.get('name'),
    username: form.get('username'),
    password: form.get('password'),
    role: 'owner',
  });
}

export async function createPerson(data) {
  await requireOwner();
  if (!['owner', 'manager', 'tech'].includes(data.role)) return { error: 'role' };
  if (data.role === 'tech' && !DEPTS.includes(data.dept)) return { error: 'Wybierz dział.' };
  return makeUser(data);
}

export async function setPassword(userId, password) {
  await requireOwner();
  if (String(password || '').length < 6) return { error: 'Min. 6 znaków.' };
  const r = await adminClient().auth.admin.updateUserById(userId, { password });
  return r.error ? { error: r.error.message } : { ok: true };
}

export async function setActive(userId, active) {
  const me = await requireOwner();
  if (me.id === userId) return { error: 'Nie możesz zablokować siebie.' };
  const admin = adminClient();
  const r = await admin.from('profiles').update({ active }).eq('id', userId);
  if (r.error) return { error: r.error.message };
  // blocked people are signed out everywhere
  await admin.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' });
  return { ok: true };
}

// change someone's name and/or login; the login is also their sign-in address
export async function renamePerson(userId, { name, username, role, dept }) {
  const me = await requireOwner();
  const admin = adminClient();
  const { data: cur } = await admin.from('profiles').select('full_name, username, role, dept').eq('id', userId).maybeSingle();
  if (!cur) return { error: 'Nie ma takiej osoby.' };
  const patch = {};
  if (role !== undefined || dept !== undefined) {
    const nr = role ?? cur.role;
    const nd = nr === 'tech' ? (dept ?? cur.dept ?? 'mech') : null;
    if (!['owner', 'manager', 'tech'].includes(nr)) return { error: 'role' };
    if (nr === 'tech' && !DEPTS.includes(nd)) return { error: 'Wybierz dział.' };
    if (nr !== cur.role && userId === me.id) return { error: 'Nie możesz zmienić własnej roli.' };
    if (cur.role === 'tech' && (nr !== 'tech' || nd !== cur.dept)) {
      const { count } = await admin.from('jobs').select('id', { count: 'exact', head: true }).eq('assignee', userId).eq('status', 'work');
      if (count) return { error: 'Najpierw technik musi skończyć prace w toku.' };
    }
    if (nr !== cur.role) { patch.role = nr; patch.lang = nr === 'tech' ? 'uz' : 'pl'; }
    if (nd !== cur.dept) patch.dept = nd;
  }
  if (name !== undefined) {
    if (!String(name).trim()) return { error: 'Podaj imię.' };
    patch.full_name = String(name).trim();
  }
  if (username !== undefined) {
    const u = clean(username);
    if (!u) return { error: 'Login: tylko litery, cyfry, kropka, myślnik.' };
    if (u !== cur.username) {
      const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('username', u);
      if (count) return { error: 'Taki login już istnieje.' };
      const e = await admin.auth.admin.updateUserById(userId, { email: `${u}@${DOMAIN}`, email_confirm: true });
      if (e.error) return { error: /already|exists|registered|duplicate/i.test(e.error.message) ? 'Taki login już istnieje.' : e.error.message };
      patch.username = u;
    }
  }
  if (!Object.keys(patch).length) return { ok: true };
  const r = await admin.from('profiles').update(patch).eq('id', userId);
  if (r.error) {
    if (patch.username) await admin.auth.admin.updateUserById(userId, { email: `${cur.username}@${DOMAIN}`, email_confirm: true });
    return { error: /duplicate|unique/i.test(r.error.message) ? 'Taki login już istnieje.' : r.error.message };
  }
  return { ok: true, username: patch.username };
}

export async function updatePerson(userId, { name, dept }) {
  await requireOwner();
  const r = await adminClient().from('profiles').update({ full_name: name, dept: dept || null }).eq('id', userId);
  return r.error ? { error: r.error.message } : { ok: true };
}
