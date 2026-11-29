"use client";

// 站内消息横幅：只认「消息已落库」这一个事件，因此生活引擎／主动消息／云端同步
// 不论从哪条链路产生的角色消息都会弹。桌面壳里原来那条链路会被壳环境分支拦住，
// 这里完全独立，不依赖壳是否支持通知。
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { CHAT_MESSAGE_PUSHED_EVENT, getActiveChatSessionId, loadChatSessions, type ChatMessage } from "@/lib/chat-storage";
import { loadCharacters } from "@/lib/character-storage";
import { CHAT_OPEN_SESSION_EVENT } from "@/lib/chat-notification-events";

type BannerState = {
  sessionId: string;
  title: string;
  body: string;
  avatar: string | null;
};

const AUTO_DISMISS_MS = 6000;

export function ChatMessageBanner() {
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [dragY, setDragY] = useState(0);
  const dragRef = useRef({ startY: 0, dy: 0, dragging: false, far: false });
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const armTimer = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setBanner(null);
      timerRef.current = null;
    }, AUTO_DISMISS_MS);
  }, [clearTimer]);

  useEffect(() => {
    const onPushed = (event: Event) => {
      const message = (event as CustomEvent<{ message?: ChatMessage }>).detail?.message;
      if (!message || message.role !== "assistant" || !message.sessionId) return;
      // 正在看这个会话就不打扰
      if (getActiveChatSessionId() === message.sessionId) return;
      const text = (message.content || "").trim();
      const body = text || (message.mediaType ? "发来一条消息" : "");
      if (!body) return;
      const sessions = loadChatSessions();
      const session = sessions.find(s => s.id === message.sessionId);
      const isGroup = session?.isGroup === true;
      const character = !isGroup && session
        ? loadCharacters().find(c => c.id === session.contactId)
        : null;
      const title = isGroup
        ? (session?.groupName || "群聊")
        : (session?.alias || character?.name || "新消息");
      dragRef.current = { startY: 0, dy: 0, dragging: false, far: false };
      setDragY(0);
      setBanner({
        sessionId: message.sessionId,
        title,
        body: body.slice(0, 120),
        avatar: character?.avatar ?? null,
      });
      armTimer();
    };
    window.addEventListener(CHAT_MESSAGE_PUSHED_EVENT, onPushed);
    return () => {
      window.removeEventListener(CHAT_MESSAGE_PUSHED_EVENT, onPushed);
      clearTimer();
    };
  }, [armTimer, clearTimer]);

  const dismiss = useCallback(() => {
    clearTimer();
    setDragY(0);
    setBanner(null);
  }, [clearTimer]);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    dragRef.current = { startY: e.clientY, dy: 0, dragging: true, far: false };
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag.dragging) return;
    const dy = Math.min(0, e.clientY - drag.startY);
    drag.dy = dy;
    if (Math.abs(dy) > 6) drag.far = true;
    setDragY(dy);
  }, []);

  const onPointerUp = useCallback(() => {
    const drag = dragRef.current;
    if (!drag.dragging) return;
    drag.dragging = false;
    if (drag.dy < -44) {
      setDragY(-220);
      window.setTimeout(() => setBanner(null), 170);
    } else {
      setDragY(0);
      armTimer();
    }
  }, [armTimer]);

  const onClick = useCallback(() => {
    const drag = dragRef.current;
    if (drag.far) { drag.far = false; return; }
    if (!banner) return;
    window.dispatchEvent(new CustomEvent(CHAT_OPEN_SESSION_EVENT, { detail: { sessionId: banner.sessionId } }));
    dismiss();
  }, [banner, dismiss]);

  if (!banner) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-label={"查看 " + banner.title + " 的新消息"}
      style={{
        position: "fixed",
        top: "calc(env(safe-area-inset-top, 0px) + 10px)",
        left: 10,
        right: 10,
        zIndex: 2147483000,
        display: "flex",
        alignItems: "center",
        gap: 10,
        minHeight: 62,
        padding: "10px 12px",
        border: "1px solid rgba(255,255,255,0.5)",
        borderRadius: 18,
        background: "color-mix(in srgb, var(--c-surface, #ffffff) 80%, transparent)",
        backdropFilter: "blur(18px) saturate(170%)",
        WebkitBackdropFilter: "blur(18px) saturate(170%)",
        boxShadow: "0 12px 30px rgba(15,23,42,0.22)",
        color: "var(--c-text, #1f2937)",
        textAlign: "left",
        cursor: "pointer",
        touchAction: "none",
        transform: dragY ? "translateY(" + dragY + "px)" : undefined,
        opacity: dragY < 0 ? Math.max(0, 1 + dragY / 160) : 1,
        transition: dragRef.current.dragging ? "none" : "transform 180ms ease, opacity 180ms ease",
      }}
    >
      {banner.avatar ? (
        <img src={banner.avatar} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
      ) : (
        <span style={{ width: 40, height: 40, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(15,23,42,0.08)", fontSize: 16, fontWeight: 600 }}>
          {banner.title.slice(0, 1) || "消"}
        </span>
      )}
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2 }}>{banner.title}</span>
        <span style={{ fontSize: 12.5, opacity: 0.72, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{banner.body}</span>
      </div>
      <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 600, opacity: 0.6 }}>查看</span>
    </button>
  );
}
