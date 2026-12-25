'use client';

import { useEffect, useState } from 'react';

/** 이보다 적게 움직인 스크롤은 손떨림으로 본다(px) */
const THRESHOLD = 8;

/** 아래로 스크롤하면 true, 위로 스크롤하거나 맨 위에 닿으면 false. 창(window) 스크롤을 구독한다. */
export function useCollapseOnScroll() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    let lastTop = window.scrollY;
    const onScroll = () => {
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      // iOS에서 끝을 넘겨 당겼다 돌아오는 움직임은 방향으로 세지 않는다
      const top = Math.min(Math.max(window.scrollY, 0), Math.max(bottom, 0));
      if (top > 0 && Math.abs(top - lastTop) < THRESHOLD) return;
      setCollapsed(top > 0 && top > lastTop);
      lastTop = top;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return collapsed;
}
