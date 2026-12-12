import { useEffect, useState } from "react";
import {
  ChevronRight,
  CircleUserRound,
  Download,
  History,
  KeyRound,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";
import Button from "./Button";
import DownloadAppModal from "./DownloadAppModal";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import Console from "../utils/console";
import { resolveAssetUrl } from "../utils/fileUpload";
import { useUser } from "../contexts/UserContext";
import { useCaptain } from "../contexts/CaptainContext";

function Sidebar() {
  const isCaptain = window.location.pathname.startsWith("/captain");
  const tokenKey = isCaptain ? "captain_token" : "token";
  const userDataKey = isCaptain ? "captain_userData" : "userData";
  const token = localStorage.getItem(tokenKey);
  const [showSidebar, setShowSidebar] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [imgError, setImgError] = useState(false);

  const { user } = useUser();
  const { captain } = useCaptain();
  const [newUser, setNewUser] = useState({});

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(userDataKey));
      const liveData = isCaptain ? captain : user;
      if (liveData && liveData.email) {
        setNewUser({
          type: isCaptain ? "captain" : "user",
          data: { ...(stored?.data || {}), ...liveData },
        });
      } else if (stored) {
        setNewUser(stored);
      }
      setImgError(false);
    } catch {
      // Ignore malformed storage
    }
  }, [user, captain, isCaptain, userDataKey, showSidebar]);

  const navigate = useNavigate();

  const logout = async () => {
    try {
      await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/${newUser?.type}/logout`,
        {
          headers: {
            token: token,
          },
        }
      );

      localStorage.removeItem(tokenKey);
      localStorage.removeItem(userDataKey);
      localStorage.removeItem("messages");
      localStorage.removeItem("rideDetails");
      localStorage.removeItem("panelDetails");
      localStorage.removeItem("showPanel");
      localStorage.removeItem("showBtn");
      localStorage.removeItem("captain_messages");
      localStorage.removeItem("captain_rideDetails");
      localStorage.removeItem("captain_showPanel");
      localStorage.removeItem("captain_showBtn");
      navigate("/");
    } catch (error) {
      Console.log("Error getting while logging out", error);
    }
  };

  const isAdmin = Boolean(newUser?.data?.isAdmin);
  const profileImgUrl = resolveAssetUrl(newUser?.data?.profileImage);

  return (
    <>
      {/* Hamburger icon */}
      <div
        className="absolute top-3 right-3 z-40 rounded-full p-2 cursor-pointer bg-white shadow-md"
        onClick={() => {
          setShowSidebar(!showSidebar);
        }}
      >
        {showSidebar ? <X /> : <Menu />}
      </div>

      {/* Sidebar */}
      <div
        className={`${
          showSidebar ? " left-0 " : " -left-[100%] "
        } z-40 transition-all duration-300 flex flex-col justify-between p-4 pb-10 w-full h-dvh bg-white absolute top-0`}
      >
        <div className="overflow-y-auto">
          <div className="flex items-center justify-between">
            <h1 className="font-semibold text-lg">Profile</h1>
            <button
              type="button"
              onClick={() => setShowSidebar(false)}
              className="p-1.5 rounded-full hover:bg-zinc-100 text-zinc-700"
              aria-label="Close profile"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mt-4">
            <div className="my-2 select-none rounded-full w-16 h-16 bg-blue-400 mx-auto flex items-center justify-center overflow-hidden">
              {profileImgUrl && !imgError ? (
                <img
                  src={profileImgUrl}
                  alt="Profile"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <h1 className="text-2xl text-white">
                  {newUser?.data?.fullname?.firstname?.[0]}
                  {newUser?.data?.fullname?.lastname?.[0]}
                </h1>
              )}
            </div>

            <h1 className="text-center font-semibold text-xl">
              {newUser?.data?.fullname?.firstname}{" "}
              {newUser?.data?.fullname?.lastname}
            </h1>
            <h1 className="mt-1 text-center text-zinc-400 ">
              {newUser?.data?.email}
            </h1>
          </div>

          <Link
            to={`/${newUser?.type}/edit-profile`}
            className="flex items-center justify-between py-4 cursor-pointer hover:bg-zinc-100 rounded-xl px-3"
          >
            <div className="flex gap-3">
              <CircleUserRound /> <h1>Edit Profile</h1>
            </div>
            <div>
              <ChevronRight />
            </div>
          </Link>

          <Link
            to={`/${newUser?.type}/rides`}
            className="flex items-center justify-between py-4 cursor-pointer hover:bg-zinc-100 rounded-xl px-3"
          >
            <div className="flex gap-3">
              <History /> <h1>Ride History</h1>
            </div>
            <div>
              <ChevronRight />
            </div>
          </Link>

          <Link
            to={`/${newUser?.type}/reset-password?token=${token}`}
            className="flex items-center justify-between py-4 cursor-pointer hover:bg-zinc-100 rounded-xl px-3"
          >
            <div className="flex gap-3">
              <KeyRound /> <h1>Change Password</h1>
            </div>
            <div>
              <ChevronRight />
            </div>
          </Link>

          {isAdmin && (
            <>
              <Link
                to="/admin/dashboard"
                className="flex items-center justify-between py-4 cursor-pointer hover:bg-zinc-100 rounded-xl px-3"
              >
                <div className="flex gap-3">
                  <LayoutDashboard /> <h1>Admin Dashboard</h1>
                </div>
                <div>
                  <ChevronRight />
                </div>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setShowSidebar(false);
                  setDownloadModalOpen(true);
                }}
                className="w-full flex items-center justify-between py-4 cursor-pointer hover:bg-zinc-100 rounded-xl px-3 text-left"
              >
                <div className="flex gap-3">
                  <Download /> <h1>Download App (All Platforms)</h1>
                </div>
                <div>
                  <ChevronRight />
                </div>
              </button>
            </>
          )}
        </div>

        <Button title={"Logout"} classes={"bg-red-600"} fun={logout} />
      </div>
      {isAdmin && (
        <DownloadAppModal
          open={downloadModalOpen}
          onClose={() => setDownloadModalOpen(false)}
          mobileOnly={false}
        />
      )}
    </>
  );
}

export default Sidebar;
