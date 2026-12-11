import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import {
  GetStarted,
  UserLogin,
  CaptainLogin,
  UserHomeScreen,
  CaptainHomeScreen,
  UserProtectedWrapper,
  CaptainProtectedWrapper,
  UserSignup,
  CaptainSignup,
  RideHistory,
  UserEditProfile,
  CaptainEditProfile,
  Error,
  ChatScreen,
  VerifyEmail,
  ResetPassword,
  ForgotPassword
} from "./screens/";
import { logger } from "./utils/logger";
import { BusinessLogo } from "./components/BusinessLogo";
import DownloadAppModal from "./components/DownloadAppModal";
import AdminDashboard from "./screens/AdminDashboard";
import { SocketDataContext } from "./contexts/SocketContext";
import { useEffect, useContext, useState } from "react";
import { Download } from "lucide-react";

function checkIsDesktop() {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchTabletOrPhone =
    /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return !isTouchTabletOrPhone && window.innerWidth >= 1024;
}

function App() {
  const [isDesktop, setIsDesktop] = useState(checkIsDesktop);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [paneWidth, setPaneWidth] = useState(() => {
    const saved = Number(localStorage.getItem("ieride_pane_width"));
    return Number.isFinite(saved) && saved >= 320 ? saved : 384;
  });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const onResize = () => setIsDesktop(checkIsDesktop());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const onPointerMove = (e) => {
      const maxW = Math.max(360, window.innerWidth - 180);
      const next = Math.min(Math.max(320, e.clientX), maxW);
      setPaneWidth(next);
      localStorage.setItem("ieride_pane_width", String(Math.round(next)));
    };
    const stopDrag = () => setIsDragging(false);

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopDrag);
      window.removeEventListener("pointercancel", stopDrag);
    };
  }, [isDragging]);

  return (
    <div className={`w-full h-dvh flex items-center ${isDragging ? "select-none" : ""}`}>
      <div
        className="relative w-full h-full bg-white overflow-hidden shrink-0"
        style={isDesktop ? { width: `${paneWidth}px` } : undefined}
      >
        <BrowserRouter>
          <LoggingWrapper />
          <Routes>
            <Route path="/" element={<GetStarted />} />
            <Route
              path="/home"
              element={
                <UserProtectedWrapper>
                  <UserHomeScreen />
                </UserProtectedWrapper>
              }
            />
            <Route path="/login" element={<UserLogin />} />
            <Route path="/signup" element={<UserSignup />} />
            <Route
              path="/user/edit-profile"
              element={
                <UserProtectedWrapper>
                  <UserEditProfile />
                </UserProtectedWrapper>
              }
            />
            <Route
              path="/user/rides"
              element={
                <UserProtectedWrapper>
                  <RideHistory />
                </UserProtectedWrapper>
              }
            />

            <Route
              path="/captain/home"
              element={
                <CaptainProtectedWrapper>
                  <CaptainHomeScreen />
                </CaptainProtectedWrapper>
              }
            />
            <Route path="/captain/login" element={<CaptainLogin />} />
            <Route path="/captain/signup" element={<CaptainSignup />} />
            <Route
              path="/captain/edit-profile"
              element={
                <CaptainProtectedWrapper>
                  <CaptainEditProfile />
                </CaptainProtectedWrapper>
              }
            />
            <Route
              path="/captain/rides"
              element={
                <CaptainProtectedWrapper>
                  <RideHistory />
                </CaptainProtectedWrapper>
              }
            />
            <Route path="/:userType/chat/:rideId" element={<ChatScreen />} />
            <Route path="/:userType/verify-email/" element={<VerifyEmail />} />
            <Route path="/:userType/forgot-password/" element={<ForgotPassword />} />
            <Route path="/:userType/reset-password/" element={<ResetPassword />} />
            <Route path="/admin/dashboard" element={<AdminDashboard />} />

            <Route path="*" element={<Error />} />
          </Routes>
        </BrowserRouter>
      </div>
      {/* Draggable divider and side panel for Desktop (Windows, macOS, Linux) only */}
      {isDesktop && (
        <>
          <div
            onPointerDown={() => setIsDragging(true)}
            title="Drag left or right to resize"
            className={`w-[2px] h-full cursor-col-resize bg-zinc-300 hover:bg-blue-500 transition-colors shrink-0 z-30 touch-none ${
              isDragging ? "bg-blue-500" : ""
            }`}
          />
          <div className="relative flex-1 h-full bg-[#eae1fe] overflow-hidden select-none">
            <div className="absolute top-4 right-4 z-10 flex items-center gap-2 bg-white/90 backdrop-blur px-3 py-1.5 rounded-full shadow-md">
              <BusinessLogo size={32} />
              <span className="text-sm font-bold tracking-tight text-black">ieRide</span>
            </div>
            <img
              className="w-full h-full object-cover mx-auto select-none"
              src="/side_illustration.jpg"
              alt="Side image"
            />
            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              className="absolute bottom-4 right-4 z-10 flex items-center gap-2 bg-black hover:bg-zinc-800 text-white px-4 py-2.5 rounded-full shadow-lg text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download size={16} />
              <span>Download App</span>
            </button>
          </div>
        </>
      )}
      <DownloadAppModal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        mobileOnly={true}
      />
    </div>
  );
}

export default App;

function LoggingWrapper() {
  const location = useLocation();
  const { socket } = useContext(SocketDataContext);

  useEffect(() => {
    if (socket) {
      logger(socket);
    }
  }, [location.pathname, location.search]);
  return null;
}