import type { ReactNode } from 'react';
import Image from 'next/image';

type PhoneMockupProps = {
  children?: ReactNode;
  scale?: number;
  /** 실제 앱 스크린샷 경로. 지정 시 가짜 상태바 없이 프레임을 이미지로 꽉 채운다. */
  screenshot?: string;
  alt?: string;
};

export function PhoneMockup({ children, scale = 1, screenshot, alt = '' }: PhoneMockupProps) {
  const width = 260 * scale;
  const height = 530 * scale;
  const radius = 36 * scale;
  const statusBarHeight = 36 * scale;

  // 실제 스크린샷 모드 — 자체 상태바를 포함하므로 풀블리드로 렌더
  if (screenshot) {
    return (
      <div
        className="relative shrink-0 overflow-hidden border-[1.5px] border-stone-200 bg-stone-50"
        style={{
          width,
          height,
          borderRadius: radius,
          boxShadow: '0 24px 80px hsl(20 6% 10% / 0.18)',
        }}
      >
        <Image
          src={screenshot}
          alt={alt}
          fill
          sizes={`${Math.round(width)}px`}
          className="object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className="relative shrink-0 overflow-hidden border-[1.5px] border-stone-200 bg-stone-50"
      style={{
        width,
        height,
        borderRadius: radius,
        boxShadow: '0 24px 80px hsl(20 6% 10% / 0.18)',
      }}
    >
      {/* status bar */}
      <div
        className="flex items-center justify-between border-b border-stone-100 bg-stone-50"
        style={{ height: statusBarHeight, padding: `0 ${18 * scale}px` }}
      >
        <span className="font-semibold text-stone-700" style={{ fontSize: 10 * scale }}>
          9:41
        </span>
        <div className="flex items-center" style={{ gap: 4 * scale }}>
          <div
            className="relative rounded-[2px] border border-stone-600"
            style={{ width: 14 * scale, height: 7 * scale }}
          >
            <div className="absolute inset-y-[1px] left-[1px] w-[80%] rounded-[1px] bg-stone-700" />
            <div className="absolute right-[-3px] top-1/4 bottom-1/4 w-[2px] rounded-[1px] bg-stone-500" />
          </div>
        </div>
      </div>

      {/* content — scaled */}
      <div
        style={{
          height: `calc(100% - ${statusBarHeight}px)`,
          width: `${100 / scale}%`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  );
}
