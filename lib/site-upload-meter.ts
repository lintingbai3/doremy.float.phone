// Counts fetch upload attempts to same-origin APIs. Only fixed categories and
// daily counters are retained. Never read a Request stream or clone any response.
const KEY = 'float_site_upload_counts_v1';
const names = {
  reply: '备用回复预约', follow: '追问预约', life: '生活现场预约',
  otherJob: '其他离线预约', manage: '预约查询、撤销与续期',
  snapshots: '日程与现实桥快照', bridge: '现实桥配置与事件', push: '其他推送',
  tool: '工具转发', model: '模型转发', image: '图片服务', voice: '语音服务',
  weixin: '微信接入', online: '在线联机', other: '其他本站接口',
};
type Group = keyof typeof names;
type Counts = { calls: number; bytes: number; unknown: number };
type Day = Partial<Record<Group, Counts>>;
type Days = Record<string, Day>;
const groups = Object.keys(names) as Group[];
let fallback: Days | null = null;

function dayKey(back = 0) {
  const date = new Date();
  date.setDate(date.getDate() - back);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function days(): Days {
  if (fallback) return fallback;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Days;
  } catch { /* unavailable storage */ }
  return {};
}

function add(group: Group, bytes: number | null) {
  const data = days();
  const today = dayKey();
  const oldest = dayKey(6);
  for (const key of Object.keys(data)) if (key < oldest || key > today) delete data[key];
  const day: Day = data[today] ?? {};
  data[today] = day;
  const row: Counts = day[group] ?? { calls: 0, bytes: 0, unknown: 0 };
  day[group] = row;
  row.calls++;
  if (bytes === null) row.unknown++;
  else row.bytes += bytes;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    fallback = null;
  } catch { fallback = data; }
}

export function readSiteUploads(span: 1 | 7) {
  const data = days();
  const selected = Array.from({ length: span }, (_, i) => data[dayKey(i)]);
  const rows = groups.map(group => {
    const totals = { group, name: names[group], calls: 0, bytes: 0, unknown: 0 };
    for (const day of selected) {
      const row = day?.[group];
      if (!row) continue;
      for (const key of ['calls', 'bytes', 'unknown'] as const) {
        if (Number.isSafeInteger(row[key]) && row[key] >= 0) totals[key] += row[key];
      }
    }
    return totals;
  }).filter(row => row.calls > 0).sort((a, b) => b.bytes - a.bytes || b.calls - a.calls);
  return { rows, temporary: !!fallback };
}

function category(path: string, method: string, body: RequestInit['body']): Group {
  if (path === '/api/push/jobs') {
    if (method !== 'POST') return 'manage';
    // The client serializes triggerKey first. Match only constant prefixes.
    if (typeof body === 'string') {
      if (body.startsWith('{"triggerKey":"reply:')) return 'reply';
      if (body.startsWith('{"triggerKey":"followup:')) return 'follow';
      if (body.startsWith('{"triggerKey":"life-scene:')) return 'life';
    }
    return 'otherJob';
  }
  if (path === '/api/push/bridge-snapshots') return 'snapshots';
  if (path.startsWith('/api/push/bridge-')) return 'bridge';
  if (path.startsWith('/api/push/')) return 'push';
  if (path.startsWith('/api/weixin')) return 'weixin';
  if (path.startsWith('/api/online/')) return 'online';
  if (path.startsWith('/api/image-')) return 'image';
  if (path.startsWith('/api/voice/')) return 'voice';
  if (path === '/api/tool-proxy') return 'tool';
  if (path === '/api/llm-proxy') return 'model';
  return 'other';
}

function byteCount(body: RequestInit['body'], request?: Request): number | null {
  if (body == null) return request?.body ? null : 0;
  if (typeof body === 'string') return new Blob([body]).size;
  if (body instanceof URLSearchParams) return new Blob([body.toString()]).size;
  if (body instanceof Blob) return body.size;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return body.byteLength;
  // Multipart and streams: do not buffer or consume an upload for measurement.
  return null;
}

export function installSiteUploadMeter(): () => void {
  const original = window.fetch;
  const measured: typeof window.fetch = (input, init) => {
    const promise = original.call(window, input, init);
    try {
      const request = input instanceof Request ? input : undefined;
      const url = new URL(request?.url ?? String(input), document.baseURI);
      if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
        const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
        add(category(url.pathname, method, init?.body), byteCount(init?.body, request));
      }
    } catch { /* measurement must never fail a request */ }
    return promise;
  };
  window.fetch = measured;
  return () => { if (window.fetch === measured) window.fetch = original; };
}
