import type { ReactNode } from 'react';
import Image from 'next/image';

type PhoneProps = {
  children?: ReactNode;
  scale?: number;
  /** 실제 앱 스크린샷 경로. 지정 시 가짜 상태바 없이 프레임을 이미지로 꽉 채운다. */
  screenshot?: string;
  alt?: string;
};

export function Phone({ children, scale = 1, screenshot, alt = '' }: PhoneProps) {
  const width = 230 * scale;
  const height = 468 * scale;
  const radius = 32 * scale;
  const statusBarHeight = 30 * scale;

  if (screenshot) {
    return (
      <div
        className="relative shrink-0 overflow-hidden border-[1.5px] border-stone-200 bg-stone-50"
        style={{
          width,
          height,
          borderRadius: radius,
          boxShadow: '0 20px 60px hsl(20 6% 10% / 0.15)',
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
      className="shrink-0 overflow-hidden border-[1.5px] border-stone-200 bg-stone-50"
      style={{
        width,
        height,
        borderRadius: radius,
        boxShadow: '0 20px 60px hsl(20 6% 10% / 0.15)',
      }}
    >
      <div
        className="flex items-center justify-between border-b border-stone-100 bg-stone-50"
        style={{ height: statusBarHeight, padding: `0 ${16 * scale}px` }}
      >
        <span className="font-semibold text-stone-700" style={{ fontSize: 9 * scale }}>
          9:41
        </span>
        <div
          className="relative rounded-[2px] border border-stone-500"
          style={{ width: 12 * scale, height: 6 * scale }}
        >
          <div className="absolute inset-y-[1px] left-[1px] w-[75%] rounded-[1px] bg-stone-600" />
        </div>
      </div>
      <div style={{ height: `calc(100% - ${statusBarHeight}px)`, overflow: 'hidden' }}>
        {children}
      </div>
    </div>
  );
}
