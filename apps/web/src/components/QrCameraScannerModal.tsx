import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, X } from '@phosphor-icons/react';
import { triggerSuccessHaptic } from '../lib/venueFeedback.ts';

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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);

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
        setErrorMsg('Camera unavailable on this device — enter the tournament invite code below.');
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
        setErrorMsg('Camera permission denied — allow camera access or enter the invite code below.');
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Tournament QR"
      onClick={onClose}
    >
      <div className="bezel-outer w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <div className="bezel-inner p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#F4F7FA]">
              <Camera size={17} weight="fill" className="text-[#00D4FF]" />
              <span>Scan Tournament QR</span>
            </div>
            <button
              type="button"
              onClick={onClose}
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
                placeholder="MK35-X9A2"
                className="w-full rounded-xl border border-white/12 bg-[#05070B] py-2 pl-9 pr-3 font-mono-num text-xs uppercase text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-extrabold text-[#05070B] disabled:opacity-40"
            >
              Join
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
