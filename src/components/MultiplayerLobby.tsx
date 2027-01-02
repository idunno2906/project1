import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  EyeOff,
  Globe,
  Lock,
  LogOut,
  Play,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { signInWithGoogle, signOutGoogle } from '../lib/firebase';
import {
  createRoom,
  joinRoom,
  normalizePinCode,
  sanitizeNickname,
  sanitizeRoomName,
  startMatch,
  subscribeToOpenRooms,
  tallyDifficultyVotes,
  tallyHiddenVotes,
  updatePlayerVote,
} from '../services/multiplayerService';
import {
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_NAME_LENGTH,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  ROOM_CODE_LENGTH,
  RoomDoc,
  RoomPlayerDoc,
  RoomVisibility,
} from '../types/multiplayer';
import { DIFFICULTIES, DIFFICULTY_ORDER, Difficulty } from '../types/sudoku';

interface MultiplayerLobbyProps {
  user: User | null;
  authLoading: boolean;
  room: RoomDoc | null;
  roomPinCode: string | null;
  players: RoomPlayerDoc[];
  activeRoomId: string | null;
  roomError: string | null;
  defaultDifficulty: Difficulty;
  defaultHiddenMode: boolean;
  onEnterRoom: (roomId: string, pinCode?: string | null) => void;
  onLeaveRoom: () => void;
  onBackToTitle: () => void;
}

type LobbyView = 'menu' | 'create' | 'browse';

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
  roomPinCode,
  players,
  activeRoomId,
  roomError,
  defaultDifficulty,
  defaultHiddenMode,
  onEnterRoom,
  onLeaveRoom,
  onBackToTitle,
}) => {
  const [view, setView] = useState<LobbyView>('menu');
  const [nickname, setNickname] = useState<string>(() => loadSavedNickname());
  const [roomNameInput, setRoomNameInput] = useState<string>('');
  const [roomVisibility, setRoomVisibility] = useState<RoomVisibility>('public');

  const [openRooms, setOpenRooms] = useState<RoomDoc[]>([]);
  const [roomsLoading, setRoomsLoading] = useState<boolean>(false);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | RoomVisibility>('all');

  const [pinModalRoom, setPinModalRoom] = useState<RoomDoc | null>(null);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);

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

  // Subscribe to open rooms while in the Find Room browser
  useEffect(() => {
    if (!user || activeRoomId || view !== 'browse') {
      return;
    }
    setRoomsLoading(true);
    setLocalError(null);
    const unsub = subscribeToOpenRooms(
      (list) => {
        setOpenRooms(list);
        setRoomsLoading(false);
      },
      () => {
        setRoomsLoading(false);
        setLocalError('Không thể tải danh sách phòng lúc này. Vui lòng thử lại.');
      }
    );
    return () => unsub();
  }, [user, activeRoomId, view]);

  const filteredRooms = useMemo(() => {
    if (visibilityFilter === 'all') return openRooms;
    return openRooms.filter((r) => r.visibility === visibilityFilter);
  }, [openRooms, visibilityFilter]);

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
    if (activeRoomId) {
      onLeaveRoom();
    }
    setLocalError(null);
    setView('menu');
    try {
      await signOutGoogle();
    } catch {
      setLocalError('Không thể đăng xuất lúc này.');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setLocalError(null);
    setBusyAction('create');
    const safeNick = sanitizeNickname(nickname, user.displayName || 'Chủ phòng');
    const safeRoom = sanitizeRoomName(roomNameInput, `Phòng của ${safeNick}`);
    setNickname(safeNick);
    saveNickname(safeNick);
    try {
      const { roomId, pinCode } = await createRoom(
        user,
        safeNick,
        safeRoom,
        roomVisibility,
        defaultDifficulty,
        defaultHiddenMode
      );
      setRoomNameInput('');
      onEnterRoom(roomId, pinCode);
    } catch {
      setLocalError('Không thể tạo phòng mới. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setBusyAction(null);
    }
  };

  const performJoin = async (targetRoom: RoomDoc, pinCode: string) => {
    if (!user) return;
    const safeNick = sanitizeNickname(nickname, user.displayName || 'Người chơi');
    setNickname(safeNick);
    saveNickname(safeNick);
    setBusyAction(`join-${targetRoom.id}`);
    setLocalError(null);
    setPinError(null);

    try {
      const res = await joinRoom(
        user,
        targetRoom.id,
        safeNick,
        pinCode,
        defaultDifficulty,
        defaultHiddenMode
      );
      if (res.ok) {
        setPinModalRoom(null);
        setPinInput('');
        onEnterRoom(res.roomId, targetRoom.visibility === 'private' ? pinCode : null);
      } else if (res.reason === 'invalid_code') {
        setPinError(`Vui lòng nhập đủ ${ROOM_CODE_LENGTH} chữ số.`);
      } else if (res.reason === 'wrong_code') {
        setPinError('Mã 6 số không đúng. Vui lòng kiểm tra và thử lại.');
      } else if (res.reason === 'not_found') {
        setPinModalRoom(null);
        setLocalError('Phòng này đã đóng hoặc không còn tồn tại.');
      } else if (res.reason === 'full') {
        setPinModalRoom(null);
        setLocalError(`Phòng đã đầy (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} người chơi).`);
      } else if (res.reason === 'already_started') {
        setPinModalRoom(null);
        setLocalError('Phòng này đã bắt đầu thi đấu.');
      }
    } catch {
      if (targetRoom.visibility === 'private') {
        setPinError('Không thể vào phòng lúc này. Vui lòng thử lại.');
      } else {
        setLocalError('Không thể vào phòng lúc này. Vui lòng thử lại.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRoomCardClick = (targetRoom: RoomDoc) => {
    if (targetRoom.playerCount >= MAX_ROOM_PLAYERS && targetRoom.hostUid !== user?.uid) {
      setLocalError(`Phòng "${targetRoom.name}" đã đầy (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS}).`);
      return;
    }
    if (targetRoom.visibility === 'private') {
      setPinError(null);
      setPinInput('');
      setPinModalRoom(targetRoom);
      return;
    }
    void performJoin(targetRoom, '');
  };

  const handleSubmitPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinModalRoom) return;
    const clean = normalizePinCode(pinInput);
    if (clean.length !== ROOM_CODE_LENGTH) {
      setPinError(`Vui lòng nhập đúng ${ROOM_CODE_LENGTH} chữ số.`);
      return;
    }
    void performJoin(pinModalRoom, clean);
  };

  const handleCopyCode = async () => {
    if (!roomPinCode) return;
    try {
      await navigator.clipboard.writeText(roomPinCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setLocalError('Không thể sao chép tự động, bạn có thể nhìn mã 6 số bên góc phải.');
    }
  };

  const handleVoteDifficulty = async (diff: Difficulty) => {
    if (!user || !room || room.status !== 'lobby') return;
    setLocalError(null);
    try {
      await updatePlayerVote(room.id, user.uid, { voteDifficulty: diff });
    } catch {
      setLocalError('Không thể cập nhật bình chọn độ khó.');
    }
  };

  const handleVoteHidden = async (enabled: boolean) => {
    if (!user || !room || room.status !== 'lobby') return;
    setLocalError(null);
    try {
      await updatePlayerVote(room.id, user.uid, { voteHidden: enabled });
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
      await updatePlayerVote(room.id, user.uid, { name: safe });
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
      await startMatch(room.id, players);
    } catch {
      setLocalError('Không thể bắt đầu trận đấu. Vui lòng thử lại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleHeaderBack = () => {
    setLocalError(null);
    if (activeRoomId) {
      onLeaveRoom();
    } else if (view !== 'menu') {
      setView('menu');
    } else {
      onBackToTitle();
    }
  };

  const backLabel = activeRoomId
    ? 'Rời phòng'
    : view !== 'menu'
    ? 'Quay lại'
    : 'Trang chủ';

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
              onClick={handleHeaderBack}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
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
              Tạo phòng Public/Private (2–{MAX_ROOM_PLAYERS} người), tìm phòng đang mở, bình chọn độ khó &amp; Chế độ ẩn rồi đua xem ai giải xong trước.
            </p>
            <p className="mt-2 text-xs text-[#64748b] dark:text-[#7c8ba1]">
              Cần đăng nhập Google để chơi online. Chế độ chơi đơn ngoại tuyến không cần đăng nhập.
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
        ) : !activeRoomId ? (
          view === 'menu' ? (
            /* Main Multiplayer Menu: Create Room or Find Room */
            <div className="max-w-2xl mx-auto space-y-6 animate-modal-enter">
              <div className="text-center">
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                  Nhiều người chơi
                </h1>
                <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8]">
                  Chọn tạo phòng mới hoặc tìm phòng đang mở để thi đấu cùng mọi người.
                </p>
              </div>

              {/* Nickname Strip */}
              <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label
                  htmlFor="mp-nickname"
                  className="text-sm font-semibold text-[#111827] dark:text-[#eef2f7] shrink-0"
                >
                  Tên hiển thị của bạn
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
                  placeholder="Nhập biệt danh..."
                  className="w-full sm:w-64 h-10 px-3 text-sm rounded-md bg-[#f8fafc] dark:bg-[#0e131b] border border-[#cbd5e1] dark:border-[#334155] text-[#111827] dark:text-[#eef2f7] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>

              {/* Two Primary Menu Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    setView('create');
                  }}
                  className="group text-left min-h-[168px] p-6 rounded-lg bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] border-t-4 border-t-[#1d4ed8] dark:border-t-[#60a5fa] hover:border-[#94a3b8] dark:hover:border-[#475569] hover:-translate-y-0.5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
                >
                  <div>
                    <div className="w-10 h-10 rounded-md bg-[#e8f0fe] dark:bg-[#1b3259] text-[#1d4ed8] dark:text-[#7cb4ff] flex items-center justify-center">
                      <Plus className="w-5 h-5" />
                    </div>
                    <h2 className="mt-4 font-display text-2xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                      Tạo phòng
                    </h2>
                    <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
                      Đặt tên phòng, chọn Public hoặc Private (kèm mã 6 số ở góc phải).
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-[#1d4ed8] dark:text-[#7cb4ff]">
                    Mở thiết lập →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    setView('browse');
                  }}
                  className="group text-left min-h-[168px] p-6 rounded-lg bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] border-t-4 border-t-emerald-600 dark:border-t-emerald-500 hover:border-[#94a3b8] dark:hover:border-[#475569] hover:-translate-y-0.5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
                >
                  <div>
                    <div className="w-10 h-10 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                      <Search className="w-5 h-5" />
                    </div>
                    <h2 className="mt-4 font-display text-2xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                      Tìm phòng
                    </h2>
                    <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
                      Xem mọi phòng Public và Private đang mở để tham gia thi đấu ngay.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Xem danh sách phòng →
                  </span>
                </button>
              </div>
            </div>
          ) : view === 'create' ? (
            /* Create Room Form */
            <form
              onSubmit={handleCreateRoom}
              className="max-w-xl mx-auto space-y-6 animate-modal-enter"
            >
              <div>
                <h1 className="font-display text-3xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                  Tạo phòng mới
                </h1>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94a3b8]">
                  Phòng chứa từ {MIN_ROOM_PLAYERS} đến {MAX_ROOM_PLAYERS} người. Sau khi tạo xong, mã 6 số ngẫu nhiên sẽ hiển thị ở góc phải phòng.
                </p>
              </div>

              <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-6 space-y-5">
                {/* Room Name */}
                <div>
                  <label
                    htmlFor="room-name"
                    className="block text-sm font-semibold text-[#111827] dark:text-[#eef2f7]"
                  >
                    Tên phòng
                  </label>
                  <input
                    id="room-name"
                    type="text"
                    maxLength={MAX_ROOM_NAME_LENGTH}
                    value={roomNameInput}
                    onChange={(e) => setRoomNameInput(e.target.value)}
                    placeholder={`VD: Phòng của ${nickname || 'bạn'}`}
                    className="mt-2 w-full h-11 px-3.5 text-sm rounded-md bg-[#f8fafc] dark:bg-[#0e131b] border border-[#cbd5e1] dark:border-[#334155] text-[#111827] dark:text-[#eef2f7] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  />
                  <p className="mt-1.5 text-xs text-[#64748b] dark:text-[#7c8ba1]">
                    Tối đa {MAX_ROOM_NAME_LENGTH} ký tự. Để trống sẽ tự đặt theo tên của bạn.
                  </p>
                </div>

                {/* Visibility Selection: Public / Private */}
                <div>
                  <p className="text-sm font-semibold text-[#111827] dark:text-[#eef2f7]">
                    Quyền vào phòng
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      aria-pressed={roomVisibility === 'public'}
                      onClick={() => setRoomVisibility('public')}
                      className={[
                        'p-4 rounded-md border text-left transition-colors cursor-pointer',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                        roomVisibility === 'public'
                          ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa]'
                          : 'bg-[#f8fafc] dark:bg-[#121822] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8]',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827] dark:text-[#eef2f7]">
                          <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                          Public
                        </span>
                        {roomVisibility === 'public' && (
                          <Check className="w-4 h-4 text-[#1d4ed8] dark:text-[#93c5fd]" />
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-[#475569] dark:text-[#94a3b8] leading-snug">
                        Mọi người trong danh sách có thể tự vào ngay không cần mã.
                      </p>
                    </button>

                    <button
                      type="button"
                      aria-pressed={roomVisibility === 'private'}
                      onClick={() => setRoomVisibility('private')}
                      className={[
                        'p-4 rounded-md border text-left transition-colors cursor-pointer',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                        roomVisibility === 'private'
                          ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa]'
                          : 'bg-[#f8fafc] dark:bg-[#121822] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8]',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827] dark:text-[#eef2f7]">
                          <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                          Private
                        </span>
                        {roomVisibility === 'private' && (
                          <Check className="w-4 h-4 text-[#1d4ed8] dark:text-[#93c5fd]" />
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-[#475569] dark:text-[#94a3b8] leading-snug">
                        Phòng vẫn hiện trong danh sách nhưng cần nhập đúng mã 6 số mới vào được.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#e8edf4] dark:border-[#253041] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setView('menu')}
                    className="h-11 px-4 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === 'create'}
                    className="h-11 inline-flex items-center justify-center gap-2 px-6 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{busyAction === 'create' ? 'Đang tạo phòng...' : 'Tạo phòng'}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* Find Room Browser (All Public + Private rooms) */
            <div className="space-y-5 animate-modal-enter">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                    Tìm phòng
                  </h1>
                  <p className="mt-1 text-sm text-[#475569] dark:text-[#94a3b8] tabular-nums">
                    Hiển thị các phòng đang chờ người chơi ({filteredRooms.length} phòng).
                  </p>
                </div>

                {/* Simple Filter Switch */}
                <div className="flex items-center gap-1 p-1 bg-[#e7ecf3] dark:bg-[#161d27] rounded-md self-start sm:self-auto">
                  {(
                    [
                      { id: 'all', label: 'Tất cả' },
                      { id: 'public', label: 'Public' },
                      { id: 'private', label: 'Private' },
                    ] as const
                  ).map((tab) => {
                    const active = visibilityFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setVisibilityFilter(tab.id)}
                        className={[
                          'px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap',
                          active
                            ? 'bg-white dark:bg-[#223047] text-[#1d4ed8] dark:text-[#93c5fd] shadow-xs font-semibold'
                            : 'text-[#475569] dark:text-[#94a3b8]',
                        ].join(' ')}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {roomsLoading ? (
                <div className="py-16 text-center text-sm text-[#64748b] dark:text-[#94a3b8]">
                  Đang tìm các phòng đang mở...
                </div>
              ) : filteredRooms.length === 0 ? (
                <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-10 text-center">
                  <p className="font-display text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
                    Chưa có phòng nào đang mở
                  </p>
                  <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94a3b8]">
                    Hãy tạo một phòng mới để bạn bè cùng tham gia thi đấu!
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('create')}
                    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tạo phòng mới</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredRooms.map((r) => {
                    const isPrivate = r.visibility === 'private';
                    const isFull = r.playerCount >= MAX_ROOM_PLAYERS;
                    const isJoining = busyAction === `join-${r.id}`;

                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={isFull || isJoining}
                        onClick={() => handleRoomCardClick(r)}
                        className={[
                          'relative text-left min-h-[132px] p-5 rounded-lg bg-white dark:bg-[#161d27]',
                          'border border-[#dce2ec] dark:border-[#2a3444]',
                          'flex flex-col justify-between transition-all',
                          isFull
                            ? 'opacity-60 cursor-not-allowed'
                            : 'hover:border-[#1d4ed8] dark:hover:border-[#60a5fa] hover:-translate-y-0.5 shadow-xs hover:shadow-md cursor-pointer',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                        ].join(' ')}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="font-display text-xl font-bold text-[#111827] dark:text-[#f1f5f9] truncate">
                              {r.name}
                            </h2>
                            <span className="font-mono text-xs font-semibold text-[#475569] dark:text-[#94a3b8] tabular-nums shrink-0">
                              {r.playerCount}/{MAX_ROOM_PLAYERS}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#64748b] dark:text-[#94a3b8] truncate">
                            Chủ phòng: {r.hostName}
                          </p>
                        </div>

                        {/* Bottom Row: Visibility indicator at bottom corner */}
                        <div className="mt-4 pt-3 border-t border-[#eef2f6] dark:border-[#222c3b] flex items-center justify-between gap-2 text-xs">
                          <span
                            className={[
                              'inline-flex items-center gap-1.5 font-semibold',
                              isPrivate
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400',
                            ].join(' ')}
                          >
                            {isPrivate ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Globe className="w-3.5 h-3.5" />
                            )}
                            <span>{isPrivate ? 'Private' : 'Public'}</span>
                          </span>

                          <span className="font-medium text-[#475569] dark:text-[#cbd5e1]">
                            {isJoining
                              ? 'Đang vào...'
                              : isFull
                              ? 'Đã đầy'
                              : isPrivate
                              ? 'Nhập mã để vào →'
                              : 'Vào ngay →'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )
        ) : !room ? (
          /* Connecting / Missing Room Fallback */
          <div className="max-w-md mx-auto mt-10 bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-6 text-center">
            <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#eef2f7]">
              Đang kết nối vào phòng...
            </h2>
            <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8]">
              Nếu phòng đã được chủ phòng đóng, bạn có thể quay lại danh sách phòng.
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
          /* Active Room Lobby & Voting View */
          <div className="space-y-6 animate-modal-enter">
            {/* Room Header Summary with 6-digit PIN Code at the RIGHT CORNER */}
            <div className="bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-[#111827] dark:text-[#f1f5f9] truncate">
                    {room.name}
                  </h1>
                  <span
                    className={[
                      'inline-flex items-center gap-1 text-xs font-semibold',
                      room.visibility === 'private'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400',
                    ].join(' ')}
                  >
                    {room.visibility === 'private' ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    {room.visibility === 'private' ? 'Private' : 'Public'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#64748b] dark:text-[#94a3b8] tabular-nums">
                  {players.length}/{MAX_ROOM_PLAYERS} người chơi · Tối thiểu{' '}
                  {MIN_ROOM_PLAYERS} người để bắt đầu · Ván {room.roundNumber}
                </p>
              </div>

              {/* Right Corner: Random 6-Digit Room Code */}
              <div className="flex flex-col sm:items-end shrink-0 pl-0 sm:pl-4 sm:border-l border-[#e8edf4] dark:border-[#253041]">
                <span className="text-[11px] font-medium text-[#64748b] dark:text-[#94a3b8]">
                  Mã phòng (6 số)
                </span>
                <div className="mt-0.5 flex items-center gap-2.5">
                  <span className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.2em] text-[#111827] dark:text-[#f1f5f9] tabular-nums">
                    {roomPinCode ?? '------'}
                  </span>
                  {roomPinCode && (
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      aria-label="Sao chép mã phòng"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff] bg-[#e8f0fe] dark:bg-[#1b3259] hover:bg-[#dbeafe] dark:hover:bg-[#234072] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Chép</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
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

      {/* Private Room 6-Digit PIN Modal */}
      {pinModalRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f172a]/45 dark:bg-black/65 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPinModalRoom(null);
              setPinInput('');
              setPinError(null);
            }
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label={`Nhập mã vào phòng ${pinModalRoom.name}`}
            onSubmit={handleSubmitPin}
            className="w-full max-w-sm bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2c384a] rounded-lg shadow-2xl p-6 animate-modal-enter"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                  Phòng Private
                </h2>
                <p className="mt-1 text-xs text-[#64748b] dark:text-[#94a3b8] truncate">
                  Nhập mã 6 số để vào phòng &ldquo;{pinModalRoom.name}&rdquo;
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => {
                  setPinModalRoom(null);
                  setPinInput('');
                  setPinError(null);
                }}
                className="p-1 rounded-md text-[#64748b] hover:text-[#111827] dark:hover:text-[#eef2f7] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              type="text"
              inputMode="numeric"
              autoFocus
              aria-label="Mã 6 số của phòng"
              maxLength={ROOM_CODE_LENGTH}
              value={pinInput}
              onChange={(e) => {
                setPinInput(normalizePinCode(e.target.value));
                if (pinError) setPinError(null);
              }}
              placeholder="000000"
              className="mt-5 w-full h-12 px-4 text-center font-mono text-2xl font-bold tracking-[0.28em] rounded-md bg-[#f8fafc] dark:bg-[#0e131b] border border-[#cbd5e1] dark:border-[#334155] text-[#111827] dark:text-[#eef2f7] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />

            {pinError && (
              <p role="alert" className="mt-2.5 text-xs font-medium text-[#be123c] dark:text-[#fb7185]">
                {pinError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPinModalRoom(null);
                  setPinInput('');
                  setPinError(null);
                }}
                className="h-10 px-4 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:bg-[#f1f5f9] dark:hover:bg-[#1f2937] rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  pinInput.length !== ROOM_CODE_LENGTH ||
                  busyAction === `join-${pinModalRoom.id}`
                }
                className="h-10 px-5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {busyAction === `join-${pinModalRoom.id}` ? 'Đang kiểm tra...' : 'Vào phòng'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
