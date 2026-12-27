import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, X } from '@phosphor-icons/react';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import { triggerSuccessHaptic } from '../lib/venueFeedback.ts';

const QR_SCANNER_COPY: Record<
  AppLocale,
  {
    title: string;
    cameraUnavailable: string;
    cameraDenied: string;
    placeholder: string;
    joinBtn: string;
    closeAria: string;
  }
> = {
  'zh-HK': {
    title: '掃碼報名賽事',
    cameraUnavailable: '此裝置無法啟用相機，請於下方直接輸入賽事邀請碼。',
    cameraDenied: '未授與相機權限，請允許相機存取或於下方手動輸入邀請碼。',
    placeholder: '輸入邀請碼（例如 BX26-OPEN）',
    joinBtn: '進入',
    closeAria: '關閉掃碼視窗',
  },
  'zh-TW': {
    title: '掃描 QR Code 報名賽事',
    cameraUnavailable: '此裝置無法啟用相機，請於下方直接輸入賽事邀請碼。',
    cameraDenied: '未授與相機權限，請允許相機存取或於下方手動輸入邀請碼。',
    placeholder: '輸入邀請碼（例如 BX26-OPEN）',
    joinBtn: '進入',
    closeAria: '關閉掃描視窗',
  },
  'zh-CN': {
    title: '扫码报名赛事',
    cameraUnavailable: '当前设备无法启用相机，请在下方直接输入赛事邀请码。',
    cameraDenied: '未授予相机权限，请允许相机访问或在下方手动输入邀请码。',
    placeholder: '输入邀请码（例如 BX26-OPEN）',
    joinBtn: '进入',
    closeAria: '关闭扫码弹窗',
  },
  en: {
    title: 'Scan Tournament QR',
    cameraUnavailable: 'Camera unavailable on this device — enter the tournament invite code below.',
    cameraDenied: 'Camera permission denied — allow camera access or enter the invite code below.',
    placeholder: 'Invite code (e.g. BX26-OPEN)',
    joinBtn: 'Join',
    closeAria: 'Close QR scanner',
  },
  ja: {
    title: '大会QRをスキャン',
    cameraUnavailable: 'この端末ではカメラを利用できません。下に招待コードを入力してください。',
    cameraDenied: 'カメラ権限が拒否されました。権限を許可するか下に招待コードを入力してください。',
    placeholder: '招待コード（例: BX26-OPEN）',
    joinBtn: '参加',
    closeAria: 'QRスキャナーを閉じる',
  },
  th: {
    title: 'สแกน QR สมัครแข่ง',
    cameraUnavailable: 'อุปกรณ์นี้ไม่รองรับกล้อง กรุณากรอกรหัสเชิญด้านล่าง',
    cameraDenied: 'ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาตหรือกรอกรหัสเชิญด้านล่าง',
    placeholder: 'รหัสเชิญ (เช่น BX26-OPEN)',
    joinBtn: 'เข้าร่วม',
    closeAria: 'ปิดตัวสแกน QR',
  },
};

interface QrCameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetectedPath: (path: string) => void;
}

export function extractRouteFromQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const joinMatch = parsed.pathname.match(/\/join\/([A-Za-z0-9_-]{3,24})/i);
    if (joinMatch?.[1]) return `/join/${encodeURIComponent(joinMatch[1].toUpperCase())}`;
    const tourneyMatch = parsed.pathname.match(/\/tournaments\/([A-Za-z0-9_-]{2,64})/i);
    if (tourneyMatch?.[1]) return `/tournaments/${encodeURIComponent(tourneyMatch[1])}`;
    const clubMatch = parsed.pathname.match(/\/clubs\/([A-Za-z0-9_-]{2,64})/i);
    if (clubMatch?.[1]) return `/clubs/${encodeURIComponent(clubMatch[1])}`;
  } catch {
    // Plain code fallback below
  }

  if (/^[A-Za-z0-9]{4,12}(?:-[A-Za-z0-9]{2,8})?$/.test(trimmed)) {
    return `/join/${encodeURIComponent(trimmed.toUpperCase())}`;
  }

  return null;
}

export function QrCameraScannerModal({
  open,
  onClose,
  onDetectedPath,
}: QrCameraScannerModalProps) {
  const { locale } = useI18n();
  const copy = QR_SCANNER_COPY[locale] ?? QR_SCANNER_COPY['zh-HK'];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [errorKind, setErrorKind] = useState<'unavailable' | 'denied' | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorKind(null);

    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const scanFrame = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            const targetPath = extractRouteFromQrPayload(decoded.data);
            if (targetPath) {
              active = false;
              triggerSuccessHaptic();
              onDetectedPath(targetPath);
              onClose();
              return;
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(scanFrame);
    };

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorKind('unavailable');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        rafId = window.requestAnimationFrame(scanFrame);
      } catch {
        setErrorKind('denied');
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onClose, onDetectedPath]);

  if (!open) return null;

  const errorMsg =
    errorKind === 'unavailable'
      ? copy.cameraUnavailable
      : errorKind === 'denied'
        ? copy.cameraDenied
        : null;

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      onClick={onClose}
    >
      <div className="bezel-outer my-auto w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <div className="bezel-inner p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#F4F7FA]">
              <Camera size={17} weight="fill" className="text-[#00D4FF]" />
              <span>{copy.title}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.closeAria}
              className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-white"
            >
              <X size={15} weight="bold" />
            </button>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#00D4FF]/35 bg-[#05070B] aspect-square flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-[#00D4FF]/70 shadow-[0_0_24px_rgba(0,212,255,0.28)]" />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/10 px-3 py-2 text-xs text-[#FFB020]">
              {errorMsg}
            </div>
          )}

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const target = extractRouteFromQrPayload(manualCode);
              if (target) {
                triggerSuccessHaptic();
                onDetectedPath(target);
                onClose();
              }
            }}
          >
            <div className="relative flex-1">
              <QrCode
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E7E94]"
              />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={copy.placeholder}
                className="w-full rounded-xl border border-white/12 bg-[#05070B] py-2 pl-9 pr-3 font-mono-num text-xs uppercase text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-extrabold text-[#05070B] disabled:opacity-40"
            >
              {copy.joinBtn}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
