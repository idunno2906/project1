import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'inline' | 'menu';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'inline',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonClass =
    variant === 'menu'
      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]'
      : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#1d4ed8] dark:text-[#93c5fd] bg-[#e8f0fe] dark:bg-[#1b3259] border border-[#bfdbfe] dark:border-[#2d4e87] hover:bg-[#dbeafe] dark:hover:bg-[#223f70] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Cài đặt project1 về máy"
        className={buttonClass}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{variant === 'menu' ? 'Cài về máy' : 'Tải app'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f172a]/45 dark:bg-black/65 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hướng dẫn cài đặt project1"
            className="w-full max-w-sm bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2c384a] rounded-lg shadow-2xl p-6 animate-modal-enter"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#e8edf4] dark:border-[#253041]">
              <h3 className="font-display text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
                Cài đặt project1
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Đóng hướng dẫn"
                className="p-1 rounded-md text-[#64748b] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[#334155] dark:text-[#cbd5e1] leading-relaxed list-decimal pl-5">
                <li>
                  Mở đường link đã xuất bản bằng trình duyệt <strong>Safari</strong> trên iPhone / iPad.
                </li>
                <li>
                  Chạm nút{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-[#111827] dark:text-[#eef2f7]">
                    Chia sẻ <Share className="w-3.5 h-3.5 inline" />
                  </span>{' '}
                  ở thanh công cụ trình duyệt.
                </li>
                <li>
                  Chọn <strong>Thêm vào MH chính</strong> rồi bấm <strong>Thêm</strong>. Ứng dụng <strong>project1</strong> sẽ hiện ngoài màn hình chính.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-[#334155] dark:text-[#cbd5e1] leading-relaxed list-decimal pl-5">
                <li>
                  Mở đường link đã xuất bản bằng trình duyệt <strong>Chrome</strong> (Android) hoặc Chrome/Edge (máy tính).
                </li>
                <li>
                  Bấm menu <strong>⋮</strong> (hoặc biểu tượng cài đặt trên thanh địa chỉ) → chọn <strong>Cài đặt ứng dụng</strong> / <strong>Thêm vào màn hình chính</strong>.
                </li>
                <li>
                  Sau khi thêm, <strong>project1</strong> mở toàn màn hình như app riêng và chơi được cả khi <strong>không có mạng</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#1e293b] dark:bg-[#e2e8f0] text-white dark:text-[#0f172a] text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Đang ngoại tuyến · Vẫn chơi bình thường</span>
    </div>
  );
};
