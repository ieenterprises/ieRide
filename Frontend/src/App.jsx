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
import { SocketDataContext } from "./contexts/SocketContext";
import { useEffect, useContext, useState } from "react";
import { ChevronLeft, Trash2 } from "lucide-react";

function App() {
  const [isWideScreen, setIsWideScreen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 640
  );
  const [paneWidth, setPaneWidth] = useState(() => {
    const saved = Number(localStorage.getItem("ieride_pane_width"));
    return Number.isFinite(saved) && saved >= 320 ? saved : 384;
  });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const onResize = () => setIsWideScreen(window.innerWidth >= 640);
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
        style={isWideScreen ? { width: `${paneWidth}px` } : undefined}
      >
        {/* Force Reset Button to clear data */}
        <div className="absolute top-36 -right-11 opacity-20 hover:opacity-100 z-50 flex items-center p-1 PL-0 gap-1 bg-zinc-50 border-2 border-r-0 border-gray-300 hover:-translate-x-11 rounded-l-md transition-all duration-300">
          <ChevronLeft />
          <button className="flex justify-center items-center w-10 h-10 rounded-lg border-2 border-red-300 bg-red-200 text-red-500" onClick={() => {
            alert("This will clear all your data and log you out to fix the app in case it got corrupted. Please confirm to proceed.");
            const confirmation = confirm("Are you sure you want to reset the app?")

            if (confirmation === true) {
              localStorage.clear();
              window.location.reload();
            }
          }}>
            <Trash2 strokeWidth={1.8} width={18} />
          </button>
        </div>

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

            <Route path="*" element={<Error />} />
          </Routes>
        </BrowserRouter>
      </div>
      {/* Draggable divider for Tablets & Desktop (hidden on phones) */}
      <div
        onPointerDown={() => setIsDragging(true)}
        title="Drag left or right to resize"
        className={`hidden sm:flex items-center justify-center w-2 h-full cursor-col-resize bg-black/90 hover:bg-blue-600 transition-colors shrink-0 z-30 touch-none ${
          isDragging ? "bg-blue-600" : ""
        }`}
      >
        <div className="w-0.5 h-10 bg-white/80 rounded-full" />
      </div>
      <div className="hidden sm:block relative flex-1 h-full bg-[#eae1fe] overflow-hidden select-none">
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2 bg-white/90 backdrop-blur px-3 py-1.5 rounded-full shadow-md">
          <BusinessLogo size={32} />
          <span className="text-sm font-bold tracking-tight text-black">ieRide</span>
        </div>
        <img
          className="w-full h-full object-cover mx-auto select-none"
          src="/side_illustration.jpg"
          alt="Side image"
        />
      </div>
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