import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  EyeOff,
  LogOut,
  Play,
  Plus,
  Users,
} from 'lucide-react';
import { signInWithGoogle, signOutGoogle } from '../lib/firebase';
import {
  createRoom,
  joinRoom,
  normalizeRoomCode,
  sanitizeNickname,
  startMatch,
  tallyDifficultyVotes,
  tallyHiddenVotes,
  updatePlayerVote,
} from '../services/multiplayerService';
import {
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  ROOM_CODE_LENGTH,
  RoomDoc,
  RoomPlayerDoc,
} from '../types/multiplayer';
import { DIFFICULTIES, DIFFICULTY_ORDER, Difficulty } from '../types/sudoku';

interface MultiplayerLobbyProps {
  user: User | null;
  authLoading: boolean;
  room: RoomDoc | null;
  players: RoomPlayerDoc[];
  activeRoomCode: string | null;
  roomError: string | null;
  defaultDifficulty: Difficulty;
  defaultHiddenMode: boolean;
  onEnterRoom: (roomCode: string) => void;
  onLeaveRoom: () => void;
  onBackToTitle: () => void;
}

const NICKNAME_STORAGE_KEY = 'project1_mp_nickname_v1';

function loadSavedNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveNickname(name: string): void {
  try {
    localStorage.setItem(NICKNAME_STORAGE_KEY, name);
  } catch {
    // Ignore storage errors
  }
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  user,
  authLoading,
  room,
  players,
  activeRoomCode,
  roomError,
  defaultDifficulty,
  defaultHiddenMode,
  onEnterRoom,
  onLeaveRoom,
  onBackToTitle,
}) => {
  const [nickname, setNickname] = useState<string>(() => loadSavedNickname());
  const [joinCode, setJoinCode] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [editingName, setEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>('');

  // Pre-fill nickname from Google displayName on first sign-in
  useEffect(() => {
    if (user && !nickname) {
      const candidate = sanitizeNickname(user.displayName || 'Người chơi');
      setNickname(candidate);
      saveNickname(candidate);
    }
  }, [user, nickname]);

  const myPlayer = useMemo(
    () => (user ? players.find((p) => p.uid === user.uid) ?? null : null),
    [players, user]
  );

  const isHost = Boolean(user && room && room.hostUid === user.uid);
  const diffSummary = useMemo(() => tallyDifficultyVotes(players), [players]);
  const hiddenSummary = useMemo(() => tallyHiddenVotes(players), [players]);

  const handleSignIn = async () => {
    setLocalError(null);
    setBusyAction('signin');
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setLocalError('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else if (code === 'auth/popup-blocked') {
        setLocalError('Trình duyệt đã chặn cửa sổ đăng nhập. Vui lòng cho phép popup rồi thử lại.');
      } else {
        setLocalError('Không thể đăng nhập bằng Google lúc này. Vui lòng thử lại.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOut = async () => {
    if (activeRoomCode) {
      onLeaveRoom();
    }
    setLocalError(null);
    try {
      await signOutGoogle();
    } catch {
      setLocalError('Không thể đăng xuất lúc này.');
    }
  };

  const handleCreateRoom = async () => {
    if (!user) return;
    setLocalError(null);
    setBusyAction('create');
    const safe = sanitizeNickname(nickname, user.displayName || 'Chủ phòng');
    setNickname(safe);
    saveNickname(safe);
    try {
      const code = await createRoom(user, safe, defaultDifficulty, defaultHiddenMode);
      onEnterRoom(code);
    } catch {
      setLocalError('Không thể tạo phòng mới. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setLocalError(null);
    const normalized = normalizeRoomCode(joinCode);
    if (normalized.length !== ROOM_CODE_LENGTH) {
      setLocalError(`Mã phòng cần đúng ${ROOM_CODE_LENGTH} ký tự (chữ và số).`);
      return;
    }

    setBusyAction('join');
    const safe = sanitizeNickname(nickname, user.displayName || 'Người chơi');
    setNickname(safe);
    saveNickname(safe);
    try {
      const res = await joinRoom(
        user,
        normalized,
        safe,
        defaultDifficulty,
        defaultHiddenMode
      );
      if (res.ok) {
        onEnterRoom(res.roomCode);
      } else if (res.reason === 'invalid_code') {
        setLocalError(`Mã phòng cần đúng ${ROOM_CODE_LENGTH} ký tự.`);
      } else if (res.reason === 'not_found') {
        setLocalError('Không tìm thấy phòng với mã này. Hãy kiểm tra lại mã.');
      } else if (res.reason === 'full') {
        setLocalError(`Phòng đã đầy (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} người chơi).`);
      } else if (res.reason === 'already_started') {
        setLocalError('Phòng này đang thi đấu, không thể tham gia giữa trận.');
      }
    } catch {
      setLocalError('Không thể tham gia phòng lúc này. Vui lòng thử lại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setLocalError('Không thể sao chép tự động, bạn có thể nhập tay mã phòng.');
    }
  };

  const handleVoteDifficulty = async (diff: Difficulty) => {
    if (!user || !room || room.status !== 'lobby') return;
    setLocalError(null);
    try {
      await updatePlayerVote(room.code, user.uid, { voteDifficulty: diff });
    } catch {
      setLocalError('Không thể cập nhật bình chọn độ khó.');
    }
  };

  const handleVoteHidden = async (enabled: boolean) => {
    if (!user || !room || room.status !== 'lobby') return;
    setLocalError(null);
    try {
      await updatePlayerVote(room.code, user.uid, { voteHidden: enabled });
    } catch {
      setLocalError('Không thể cập nhật bình chọn Chế độ ẩn.');
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !room || room.status !== 'lobby') return;
    const safe = sanitizeNickname(nameDraft, user.displayName || 'Người chơi');
    setLocalError(null);
    try {
      await updatePlayerVote(room.code, user.uid, { name: safe });
      setNickname(safe);
      saveNickname(safe);
      setEditingName(false);
    } catch {
      setLocalError('Không thể đổi tên hiển thị lúc này.');
    }
  };

  const handleStartMatch = async () => {
    if (!room || !isHost || players.length < MIN_ROOM_PLAYERS) return;
    setLocalError(null);
    setBusyAction('start');
    try {
      await startMatch(room.code, players);
    } catch {
      setLocalError('Không thể bắt đầu trận đấu. Vui lòng thử lại.');
    } finally {
      setBusyAction(null);
    }
  };

  const totalVotes = Math.max(1, players.length);
  const leadingDiffText =
    diffSummary.leaders.length === 1
      ? DIFFICULTIES[diffSummary.leaders[0]].label
      : `Hòa (${diffSummary.leaders.map((d) => DIFFICULTIES[d].label).join(' / ')})`;
  const leadingHiddenText =
    hiddenSummary.leader === 'on'
      ? 'Bật Chế độ ẩn'
      : hiddenSummary.leader === 'off'
      ? 'Tắt Chế độ ẩn'
      : 'Hòa (Bật / Tắt)';

  const shownError = localError || roomError;

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] dark:bg-[#0e131b] text-[#111827] dark:text-[#e6ecf5] transition-colors duration-200 pb-[env(safe-area-inset-bottom)]">
      {/* Top Bar */}
      <header className="w-full pt-[env(safe-area-inset-top)] border-b border-[#e2e7ef] dark:border-[#1f2937] bg-white/85 dark:bg-[#121822]/85 backdrop-blur-sm">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={activeRoomCode ? onLeaveRoom : onBackToTitle}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{activeRoomCode ? 'Rời phòng' : 'Trang chủ'}</span>
            </button>

            <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1] dark:text-[#334155]">
              |
            </span>

            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <img
                src="/pwa-192x192.png"
                alt="Logo project1"
                className="w-7 h-7 rounded bg-white p-[1px] border border-[#dce2ec] dark:border-transparent object-contain"
              />
              <span className="font-display text-lg font-bold tracking-tight text-[#111827] dark:text-[#f1f5f9]">
                Nhiều người chơi
              </span>
            </div>
          </div>

          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#be123c] dark:hover:text-[#fb7185] hover:bg-[#f1f5f9] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[960px] mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {shownError && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-md bg-[#fff1f2] dark:bg-[#351722] border border-[#fecdd3] dark:border-[#881337] text-sm text-[#9f1239] dark:text-[#fda4af]"
          >
            {shownError}
          </div>
        )}

        {/* Loading Auth State */}
        {authLoading ? (
          <div className="py-20 text-center text-sm text-[#64748b] dark:text-[#94a3b8]">
            Đang kiểm tra tài khoản...
          </div>
        ) : !user ? (
          /* Google Sign-In Gate */
          <div className="max-w-md mx-auto mt-6 bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-6 sm:p-8 text-center animate-modal-enter">
            <div className="mx-auto w-12 h-12 rounded-full bg-[#e8f0fe] dark:bg-[#1b3259] text-[#1d4ed8] dark:text-[#7cb4ff] flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
              Thi đấu trực tuyến
            </h1>
            <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              Tạo phòng tối đa {MAX_ROOM_PLAYERS} người chơi, bình chọn độ khó &amp; Chế độ ẩn, rồi cùng đua xem ai giải xong trước.
            </p>
            <p className="mt-2 text-xs text-[#64748b] dark:text-[#7c8ba1]">
              Cần đăng nhập Google để tham gia phòng đấu online. Chế độ chơi đơn ngoại tuyến không cần đăng nhập.
            </p>

            <button
              type="button"
              onClick={handleSignIn}
              disabled={busyAction === 'signin'}
              className="mt-6 w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busyAction === 'signin' ? 'Đang mở đăng nhập...' : 'Đăng nhập bằng Google'}
            </button>

            <button
              type="button"
              onClick={onBackToTitle}
              className="mt-3 w-full h-10 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] transition-colors cursor-pointer"
            >
              Quay lại màn hình chính
            </button>
          </div>
        ) : !activeRoomCode ? (
          /* Create / Join Room Screen */
          <div className="space-y-6 animate-modal-enter">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                Sảnh nhiều người chơi
              </h1>
              <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94a3b8]">
                Mỗi phòng chứa từ {MIN_ROOM_PLAYERS} đến {MAX_ROOM_PLAYERS} người chơi. Độ khó và Chế độ ẩn được chọn theo phiếu bầu cao nhất.
              </p>
            </div>

            {/* Nickname Field */}
            <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-5">
              <label
                htmlFor="mp-nickname"
                className="block text-sm font-semibold text-[#111827] dark:text-[#eef2f7]"
              >
                Tên hiển thị trong phòng
              </label>
              <input
                id="mp-nickname"
                type="text"
                maxLength={MAX_NICKNAME_LENGTH}
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  saveNickname(e.target.value);
                }}
                placeholder="Nhập biệt danh của bạn..."
                className="mt-2 w-full sm:max-w-xs h-10 px-3 text-sm rounded-md bg-[#f8fafc] dark:bg-[#0e131b] border border-[#cbd5e1] dark:border-[#334155] text-[#111827] dark:text-[#eef2f7] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
              <p className="mt-1.5 text-xs text-[#64748b] dark:text-[#7c8ba1]">
                Tối đa {MAX_NICKNAME_LENGTH} ký tự. Chỉ hiển thị biệt danh này cho người cùng phòng.
              </p>
            </div>

            {/* Two-Column Action Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Create Room */}
              <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-6 flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                    Tạo phòng mới
                  </h2>
                  <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
                    Bạn sẽ là chủ phòng và nhận một mã 6 ký tự để gửi cho bạn bè cùng tham gia bình chọn.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateRoom}
                  disabled={busyAction !== null}
                  className="mt-6 w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {busyAction === 'create' ? 'Đang tạo phòng...' : 'Tạo phòng mới'}
                  </span>
                </button>
              </div>

              {/* Join Room */}
              <form
                onSubmit={handleJoinRoom}
                className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-6 flex flex-col justify-between"
              >
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                    Vào phòng bằng mã
                  </h2>
                  <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
                    Nhập mã phòng 6 ký tự do chủ phòng chia sẻ để tham gia.
                  </p>

                  <input
                    type="text"
                    aria-label="Mã phòng 6 ký tự"
                    maxLength={ROOM_CODE_LENGTH}
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                    placeholder="VD: AB7K2M"
                    className="mt-4 w-full h-11 px-3.5 text-base font-mono tracking-[0.22em] uppercase text-center rounded-md bg-[#f8fafc] dark:bg-[#0e131b] border border-[#cbd5e1] dark:border-[#334155] text-[#111827] dark:text-[#eef2f7] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyAction !== null || joinCode.length < ROOM_CODE_LENGTH}
                  className="mt-4 w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-[#111827] dark:text-[#eef2f7] bg-[#e7ecf3] dark:bg-[#1f2937] hover:bg-[#dbe3ee] dark:hover:bg-[#2a364a] rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>{busyAction === 'join' ? 'Đang vào phòng...' : 'Vào phòng'}</span>
                </button>
              </form>
            </div>
          </div>
        ) : !room ? (
          /* Room Deleted / Missing Fallback */
          <div className="max-w-md mx-auto mt-10 bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-6 text-center">
            <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#eef2f7]">
              Đang kết nối phòng {activeRoomCode}...
            </h2>
            <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8]">
              Nếu phòng đã bị đóng bởi chủ phòng, bạn có thể quay lại tạo phòng mới.
            </p>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
            >
              Quay lại sảnh
            </button>
          </div>
        ) : (
          /* Active Lobby & Voting View */
          <div className="space-y-6 animate-modal-enter">
            {/* Room Header Summary */}
            <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#64748b] dark:text-[#94a3b8]">
                  Mã phòng thi đấu
                </p>
                <div className="mt-1 flex items-center gap-3">
                  <span className="font-mono text-3xl font-bold tracking-[0.18em] text-[#111827] dark:text-[#f1f5f9] tabular-nums">
                    {room.code}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff] bg-[#e8f0fe] dark:bg-[#1b3259] hover:bg-[#dbeafe] dark:hover:bg-[#234072] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép mã</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-1 text-sm text-[#475569] dark:text-[#94a3b8] tabular-nums">
                <span className="font-semibold text-[#111827] dark:text-[#eef2f7]">
                  {players.length}/{MAX_ROOM_PLAYERS} người chơi
                </span>
                <span className="text-xs text-[#64748b] dark:text-[#7c8ba1]">
                  Tối thiểu {MIN_ROOM_PLAYERS} người để bắt đầu · Ván {room.roundNumber}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Players List */}
              <section className="lg:col-span-5 bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e8edf4] dark:border-[#253041]">
                  <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
                    Người chơi ({players.length}/{MAX_ROOM_PLAYERS})
                  </h2>
                  {myPlayer && !editingName && (
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(myPlayer.name);
                        setEditingName(true);
                      }}
                      className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff] hover:underline cursor-pointer"
                    >
                      Đổi tên
                    </button>
                  )}
                </div>

                {editingName && (
                  <form onSubmit={handleSaveName} className="mt-3 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={MAX_NICKNAME_LENGTH}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="flex-1 h-9 px-2.5 text-sm rounded-md bg-[#f8fafc] dark:bg-[#0e131b] border border-[#cbd5e1] dark:border-[#334155] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 text-xs font-semibold text-white bg-[#1d4ed8] rounded-md cursor-pointer"
                    >
                      Lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="h-9 px-2.5 text-xs font-medium text-[#64748b] dark:text-[#94a3b8] cursor-pointer"
                    >
                      Hủy
                    </button>
                  </form>
                )}

                <ul className="mt-3 divide-y divide-[#eef2f6] dark:divide-[#222c3b]">
                  {players.map((p) => {
                    const isSelf = p.uid === user.uid;
                    const isPlayerHost = p.uid === room.hostUid;
                    return (
                      <li
                        key={p.uid}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-medium text-[#111827] dark:text-[#eef2f7]">
                            {isPlayerHost && (
                              <Crown
                                className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                                aria-label="Chủ phòng"
                              />
                            )}
                            <span className="truncate">{p.name}</span>
                            {isSelf && (
                              <span className="text-xs font-normal text-[#1d4ed8] dark:text-[#7cb4ff] shrink-0">
                                (Bạn)
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#64748b] dark:text-[#7c8ba1]">
                            {isPlayerHost ? 'Chủ phòng · ' : ''}
                            Vote: {DIFFICULTIES[p.voteDifficulty].label} · Ẩn:{' '}
                            {p.voteHidden ? 'Bật' : 'Tắt'}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Voting Panel */}
              <section className="lg:col-span-7 bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-5 flex flex-col justify-between gap-6">
                <div className="space-y-6">
                  {/* Difficulty Vote */}
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#e8edf4] dark:border-[#253041]">
                      <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
                        Bình chọn độ khó
                      </h2>
                      <span className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]">
                        Đang dẫn đầu: {leadingDiffText}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {DIFFICULTY_ORDER.map((diff) => {
                        const count = diffSummary.counts[diff];
                        const pct = Math.round((count / totalVotes) * 100);
                        const isMine = myPlayer?.voteDifficulty === diff;
                        const isLeading = diffSummary.leaders.includes(diff) && count > 0;

                        return (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => handleVoteDifficulty(diff)}
                            className={[
                              'p-3 rounded-md border text-left transition-colors cursor-pointer',
                              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                              isMine
                                ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa]'
                                : 'bg-[#f8fafc] dark:bg-[#121822] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8] dark:hover:border-[#475569]',
                            ].join(' ')}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={[
                                  'text-sm font-semibold',
                                  isMine
                                    ? 'text-[#1d4ed8] dark:text-[#93c5fd]'
                                    : 'text-[#111827] dark:text-[#eef2f7]',
                                ].join(' ')}
                              >
                                {DIFFICULTIES[diff].label}
                              </span>
                              <span className="font-mono text-xs font-medium text-[#475569] dark:text-[#94a3b8] tabular-nums">
                                {count} phiếu
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full rounded-full bg-[#e2e8f0] dark:bg-[#253041] overflow-hidden">
                              <div
                                className={[
                                  'h-full transition-all duration-200',
                                  isLeading
                                    ? 'bg-[#1d4ed8] dark:bg-[#60a5fa]'
                                    : 'bg-[#94a3b8] dark:bg-[#475569]',
                                ].join(' ')}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Hidden Mode Vote */}
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#e8edf4] dark:border-[#253041]">
                      <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-[#eef2f7] inline-flex items-center gap-2">
                        <EyeOff className="w-4 h-4 text-[#475569] dark:text-[#94a3b8]" />
                        Bình chọn Chế độ ẩn
                      </h2>
                      <span className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]">
                        Đang dẫn đầu: {leadingHiddenText}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      {[
                        { value: true, label: 'Bật Chế độ ẩn', count: hiddenSummary.on },
                        { value: false, label: 'Tắt Chế độ ẩn', count: hiddenSummary.off },
                      ].map((opt) => {
                        const pct = Math.round((opt.count / totalVotes) * 100);
                        const isMine = myPlayer?.voteHidden === opt.value;
                        const isLeading =
                          (opt.value && hiddenSummary.leader === 'on') ||
                          (!opt.value && hiddenSummary.leader === 'off');

                        return (
                          <button
                            key={String(opt.value)}
                            type="button"
                            onClick={() => handleVoteHidden(opt.value)}
                            className={[
                              'p-3 rounded-md border text-left transition-colors cursor-pointer',
                              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                              isMine
                                ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa]'
                                : 'bg-[#f8fafc] dark:bg-[#121822] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8] dark:hover:border-[#475569]',
                            ].join(' ')}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={[
                                  'text-sm font-semibold',
                                  isMine
                                    ? 'text-[#1d4ed8] dark:text-[#93c5fd]'
                                    : 'text-[#111827] dark:text-[#eef2f7]',
                                ].join(' ')}
                              >
                                {opt.label}
                              </span>
                              <span className="font-mono text-xs font-medium text-[#475569] dark:text-[#94a3b8] tabular-nums">
                                {opt.count} phiếu
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full rounded-full bg-[#e2e8f0] dark:bg-[#253041] overflow-hidden">
                              <div
                                className={[
                                  'h-full transition-all duration-200',
                                  isLeading
                                    ? 'bg-[#1d4ed8] dark:bg-[#60a5fa]'
                                    : 'bg-[#94a3b8] dark:bg-[#475569]',
                                ].join(' ')}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <p className="mt-3 text-xs text-[#64748b] dark:text-[#7c8ba1]">
                      Lưu ý: Nếu hòa phiếu, hệ thống sẽ chọn ngẫu nhiên giữa các lựa chọn dẫn đầu. Trong trận thi đấu, tính năng Gợi ý sẽ tạm khóa để đảm bảo công bằng.
                    </p>
                  </div>
                </div>

                {/* Host Start / Guest Waiting Action */}
                <div className="pt-4 border-t border-[#e8edf4] dark:border-[#253041] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {isHost ? (
                    <>
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                        {players.length < MIN_ROOM_PLAYERS
                          ? `Cần tối thiểu ${MIN_ROOM_PLAYERS} người chơi để bắt đầu.`
                          : 'Đã đủ điều kiện. Bạn có thể bắt đầu trận đấu.'}
                      </p>
                      <button
                        type="button"
                        onClick={handleStartMatch}
                        disabled={players.length < MIN_ROOM_PLAYERS || busyAction === 'start'}
                        className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          {busyAction === 'start' ? 'Đang tạo bảng...' : 'Bắt đầu trận đấu'}
                        </span>
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-[#475569] dark:text-[#94a3b8]">
                      Đang chờ chủ phòng bắt đầu trận đấu...
                    </p>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
