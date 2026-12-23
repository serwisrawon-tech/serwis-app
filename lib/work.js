// Car status and division routing, shared by all screens.
export function carStatus(car, jobs, issues) {
  if (car.closed_at) return 'out';
  if (issues.some((i) => i.status === 'open')) return 'issue';
  if (jobs.length && jobs.every((j) => j.status === 'done')) return 'ready';
  if (jobs.some((j) => j.status === 'work' && j.waiting_since)) return 'wait';
  if (jobs.some((j) => j.status !== 'new')) return 'work';
  return 'new';
}

export const byPos = (a, b) => a.position - b.position;

export function currentDept(jobs) {
  const j = [...jobs].sort(byPos).find((x) => x.status !== 'done');
  return j ? j.dept : null;
}

// a job can start when every earlier job of another division is done
export function jobReady(job, carJobs) {
  return carJobs.every((x) => x.position >= job.position || x.dept === job.dept || x.status === 'done');
}

export function route(jobs) {
  const sorted = [...jobs].sort(byPos);
  const seen = [];
  for (const j of sorted) if (!seen.includes(j.dept)) seen.push(j.dept);
  const cur = currentDept(jobs);
  return seen.map((d) => ({
    d,
    cur: d === cur,
    done: sorted.filter((j) => j.dept === d).every((j) => j.status === 'done'),
  }));
}

export const elapsedMin = (since) => Math.max(1, Math.round((Date.now() - new Date(since).getTime()) / 60000));

// minutes of real work: the clock stands still while the technician waits for parts
export function workedMin(j) {
  const end = j.waiting_since ? new Date(j.waiting_since).getTime() : Date.now();
  return Math.max(1, Math.round((end - new Date(j.started_at).getTime()) / 60000) - (j.waited_min || 0));
}

export function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
