"use client";

import { useEffect, useState } from 'react';
import { deviceUploadsEnabled, setDeviceUploadsEnabled, canScheduleOffline } from '@/lib/offline-upload-policy';
import { readSiteUploads } from '@/lib/site-upload-meter';

function formatBytes(n: number) {
  if (n < 1000) return `${n} B`;
  if (n < 1000000) return `${(n / 1000).toFixed(1)} KB`;
  if (n < 1000000000) return `${(n / 1000000).toFixed(2)} MB`;
  return `${(n / 1000000000).toFixed(2)} GB`;
}

function snapshot(span: 1 | 7) {
  return { ...readSiteUploads(span), enabled: deviceUploadsEnabled(), allowed: canScheduleOffline() };
}

export function SiteUploadPanel() {
  const [span, setSpan] = useState<1 | 7>(1);
  const [data, setData] = useState<ReturnType<typeof snapshot> | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const refresh = () => setData(snapshot(span));
    refresh();
    const timer = window.setInterval(refresh, 3000);
    return () => window.clearInterval(timer);
  }, [span]);
  if (!data) return null;
  const totals = data.rows.reduce((a, r) => ({ bytes: a.bytes + r.bytes, unknown: a.unknown + r.unknown, calls: a.calls + r.calls }), { bytes: 0, unknown: 0, calls: 0 });
  const toggle = () => {
    setError(!setDeviceUploadsEnabled(!data.enabled));
    setData(snapshot(span));
  };
  return (
    <section className="menu-group" style={{ display: 'grid', gap: 12, padding: '18px 16px', minWidth: 0 }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="menu-label">本机离线预约上传</div>
          <div className="menu-desc" role="status">{!data.enabled ? '已关闭 · 省流量' : data.allowed ? '已允许上传' : '本机已允许，云端任务关闭中'}</div>
        </div>
        <button type="button" role="switch" aria-label="本机离线预约上传" aria-checked={data.enabled} data-ui="toggle" data-checked={data.enabled ? '' : undefined} className="ui-toggle shrink-0" onClick={toggle}>
          <span className="ui-toggle-knob" />
        </button>
      </div>
      {error && <p role="alert">无法保存开关，请检查本机存储。当前状态以开关显示为准。</p>}
      <div className="menu-desc !mt-0">关闭后保留前台聊天和追问，暂停为新回复、追问、定时联系等上传离线预约，并暂停生活日程快照同步。退出应用后云端无法接手这些新回复。已有预约不会自动删除。</div>
      <div className="menu-desc !mt-0">恢复时还需开启「离线推送 → 云端任务」。本机开关不操作 Supabase，也不关闭系统通知或云备份。</div>
      <div className="rounded-2xl bg-black/[0.035] p-3.5" style={{ minWidth: 0 }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="menu-label">本站上传估算</span>
          <div className="flex gap-1">
            {([1, 7] as const).map(d => <button key={d} type="button" aria-pressed={span === d} className="rounded-xl px-3 py-2 text-xs" style={span === d ? { background: '#246657', color: 'white' } : { color: 'inherit' }} onClick={() => { setSpan(d); setData(snapshot(d)); }}>{d === 1 ? '今天' : '近 7 天'}</button>)}
          </div>
        </div>
        <div className="my-3 flex items-baseline gap-2 tabular-nums"><strong className="text-2xl">{formatBytes(totals.bytes)}</strong><span className="menu-desc !mt-0">{totals.calls} 次请求</span></div>
        {data.rows.map(row => <div key={row.group} className="mb-3">
          <div className="flex flex-wrap justify-between gap-1 text-sm"><span>{row.name}</span><span className="tabular-nums">{row.calls} 次 · {formatBytes(row.bytes)}</span></div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-black/5"><div className="h-full rounded-full" style={{ background: '#419b88', width: `${totals.bytes ? 100 * row.bytes / totals.bytes : 0}%` }} /></div>
        </div>)}
        {!data.rows.length && <div className="menu-desc">这段时间尚未记录到本站接口请求。</div>}
        {!data.allowed && !data.rows.some(row => ['reply', 'follow', 'life', 'otherJob'].includes(row.group)) && <div className="menu-desc">所选时段内未记录到新预约上传。查询和撤销单独计数。</div>}
        {totals.unknown > 0 && <div className="menu-desc">其中 {totals.unknown} 次无法测量大小，仅计次数。</div>}
        {data.temporary && <div className="menu-desc">本机存储暂不可用，新增记录可能在退出后丢失。</div>}
      </div>
      <div className="menu-desc !mt-0">从新版启用时开始，按本机日期统计页面发往本站 /api/ 的 fetch 请求体，含失败尝试。仅本机保存最近 7 天的分类汇总。不含下载、请求头、原生请求或直连其他网站的流量，与 Vercel 计量会有差异。</div>
    </section>
  );
}
