import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { Button, Heading, Input } from "../components";
import axios from "axios";
import { useUser } from "../contexts/UserContext";
import { ArrowLeft, Camera, FileText, ShieldCheck, Trash2 } from "lucide-react";
import Console from "../utils/console";
import { useAlert } from "../hooks/useAlert";
import { Alert } from "../components";
import { fileToUploadPayload, resolveAssetUrl } from "../utils/fileUpload";
import { COUNTRIES, getCountryByCode } from "../utils/countries";

function UserEditProfile() {
  const token = localStorage.getItem("token");
  const [responseError, setResponseError] = useState("");
  const [loading, setLoading] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const [profilePicUpload, setProfilePicUpload] = useState(null);
  const [removeProfilePic, setRemoveProfilePic] = useState(false);
  const [idDocUpload, setIdDocUpload] = useState(null);
  const [pendingCountryUpdate, setPendingCountryUpdate] = useState(null);
  const profilePicInputRef = useRef(null);
  const { alert, showAlert, hideAlert } = useAlert();

  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm();

  const { user, setUser } = useUser();
  const navigation = useNavigate();

  const handleProfilePicChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const payload = await fileToUploadPayload(file);
    setRemoveProfilePic(false);
    setProfilePicUpload(payload);
  };

  const handleDeleteProfilePic = async () => {
    if (profilePicInputRef.current) {
      profilePicInputRef.current.value = "";
    }
    setProfilePicUpload(null);
    setRemoveProfilePic(true);

    if (!user?.profileImage) return;

    try {
      setDeletingPhoto(true);
      const response = await axios.delete(
        `${import.meta.env.VITE_SERVER_URL}/user/profile-image`,
        { headers: { token } }
      );
      if (response.data?.user) {
        setUser(response.data.user);
        localStorage.setItem(
          "userData",
          JSON.stringify({ type: "user", data: response.data.user })
        );
      }
      showAlert("Photo Deleted", "Your profile picture has been removed.", "success");
    } catch (error) {
      showAlert(
        "Delete Failed",
        error.response?.data?.message || "Could not delete profile picture.",
        "failure"
      );
    } finally {
      setDeletingPhoto(false);
    }
  };

  const handleIdDocChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const payload = await fileToUploadPayload(file);
    setIdDocUpload(payload);
  };

  const submitProfileUpdate = async (data) => {
    const userData = {
      fullname: {
        firstname: data.firstname,
        lastname: data.lastname,
      },
      phone: data.phone,
      country: data.country || user?.country || "",
      idType: data.idType || "",
      idNumber: data.idNumber || "",
      ...(profilePicUpload
        ? { profileImageUpload: profilePicUpload }
        : removeProfilePic
        ? { removeProfileImage: true }
        : {}),
      ...(idDocUpload ? { idDocumentUpload: idDocUpload } : {}),
    };
    Console.log(userData);
    try {
      setLoading(true);
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/user/update`,
        userData,
        {
          headers: {
            token: token,
          },
        }
      );
      if (response.data?.user) {
        setUser(response.data.user);
        localStorage.setItem(
          "userData",
          JSON.stringify({ type: "user", data: response.data.user })
        );
      }
      setPendingCountryUpdate(null);
      showAlert("Edit Successful", "Your profile & verification details have been updated", "success");

      setTimeout(() => {
        navigation("/home");
      }, 2000);
    } catch (error) {
      const msg =
        error.response?.data?.[0]?.msg ||
        error.response?.data?.message ||
        "Failed to update profile";
      showAlert("Some Error occured", msg, "failure");
      Console.log(error.response);
    } finally {
      setLoading(false);
    }
  };

  const updateUserProfile = async (data) => {
    const prevCountry = String(user?.country || "").trim().toUpperCase();
    const nextCountry = String(data.country || "").trim().toUpperCase();
    if (prevCountry && nextCountry && prevCountry !== nextCountry) {
      setPendingCountryUpdate(data);
      return;
    }
    await submitProfileUpdate(data);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setResponseError("");
    }, 5000);
    return () => clearTimeout(t);
  }, [responseError]);

  const avatarPreview =
    profilePicUpload?.dataUrl ||
    (!removeProfilePic ? resolveAssetUrl(user?.profileImage) : "");
  const kycStatus = user?.kycStatus || "unverified";

  return (
    <div className="w-full h-dvh flex flex-col justify-between p-4 pt-6 overflow-y-auto">
      <Alert
        heading={alert.heading}
        text={alert.text}
        isVisible={alert.isVisible}
        onClose={hideAlert}
        type={alert.type}
      />
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex gap-3">
            <ArrowLeft
              strokeWidth={3}
              className="mt-[5px] cursor-pointer"
              onClick={() => navigation(-1)}
            />
            <Heading title={"Edit Profile"} />
          </div>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
              kycStatus === "verified"
                ? "bg-emerald-100 text-emerald-800"
                : kycStatus === "pending"
                ? "bg-amber-100 text-amber-800"
                : "bg-zinc-100 text-zinc-600"
            }`}
          >
            <ShieldCheck size={13} />
            {kycStatus === "verified"
              ? "Verified"
              : kycStatus === "pending"
              ? "Pending Review"
              : "Unverified"}
          </span>
        </div>

        {/* Profile Picture Upload */}
        <div className="flex items-center gap-4 my-3 p-3 bg-zinc-50 rounded-xl border border-zinc-200">
          <div className="relative w-16 h-16 rounded-full bg-blue-500 text-white flex items-center justify-center overflow-hidden shrink-0">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl font-bold">
                {user?.fullname?.firstname?.[0]}
                {user?.fullname?.lastname?.[0]}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-zinc-900">Profile Picture</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold bg-black text-white px-3 py-1.5 rounded-lg cursor-pointer hover:bg-zinc-800">
                <Camera size={14} />
                Upload Photo
                <input
                  ref={profilePicInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProfilePicChange}
                  className="hidden"
                />
              </label>
              {avatarPreview && (
                <button
                  type="button"
                  disabled={deletingPhoto}
                  onClick={handleDeleteProfilePic}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-red-50 text-red-600 border border-red-200 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-red-100 disabled:opacity-60"
                >
                  <Trash2 size={14} />
                  {deletingPhoto ? "Deleting..." : "Delete Photo"}
                </button>
              )}
            </div>
          </div>
        </div>

        <Input
          label={"Email"}
          type={"email"}
          name={"email"}
          register={register}
          error={errors.email}
          defaultValue={user?.email}
          disabled={true}
        />
        <form onSubmit={handleSubmit(updateUserProfile)}>
          <Input
            label={"First name"}
            name={"firstname"}
            register={register}
            error={errors.firstname}
            defaultValue={user?.fullname?.firstname}
          />
          <Input
            label={"Last name"}
            name={"lastname"}
            register={register}
            error={errors.lastname}
            defaultValue={user?.fullname?.lastname}
          />
          <Input
            label={"Phone Number"}
            type={"number"}
            name={"phone"}
            register={register}
            error={errors.phone}
            defaultValue={user?.phone}
          />
          <div className="my-2">
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-sm">Country</label>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                Currency: {user?.currency || getCountryByCode(user?.country)?.currencyCode || "USD"}
              </span>
            </div>
            <select
              {...register("country")}
              defaultValue={user?.country || ""}
              className="w-full bg-zinc-100 px-4 py-3 rounded-lg outline-none text-sm"
            >
              <option value="" disabled>
                Select your country
              </option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.currencyCode} - {c.currencySymbol})
                </option>
              ))}
            </select>
          </div>

          {/* Identity Verification */}
          <div className="mt-4 pt-3 border-t space-y-2">
            <h3 className="text-sm font-bold text-zinc-900">
              Identity Verification (Country ID)
            </h3>
            <div className="my-2">
              <label className="font-semibold text-sm block mb-1">
                Identification Type
              </label>
              <select
                {...register("idType")}
                defaultValue={user?.idType || "National ID / NIN"}
                className="w-full bg-zinc-100 px-4 py-3 rounded-lg outline-none text-sm"
              >
                <option value="National ID / NIN">National ID / NIN</option>
                <option value="International Passport">International Passport</option>
                <option value="Driver's License">Driver&apos;s License</option>
                <option value="Voter's Card / State ID">Voter&apos;s Card / State ID</option>
              </select>
            </div>
            <Input
              label={"Identification Number"}
              name={"idNumber"}
              placeholder={"Enter your valid ID number"}
              register={register}
              error={errors.idNumber}
              defaultValue={user?.idNumber || ""}
            />
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
              <p className="text-xs font-semibold text-zinc-800 mb-1.5">
                Upload Valid Identification Document (Image or PDF)
              </p>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold bg-zinc-900 text-white px-3 py-1.5 rounded-lg cursor-pointer hover:bg-zinc-700">
                <FileText size={14} />
                {idDocUpload ? idDocUpload.name : "Choose ID Document"}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleIdDocChange}
                  className="hidden"
                />
              </label>
              {user?.idDocument?.url && !idDocUpload && (
                <a
                  href={resolveAssetUrl(user.idDocument.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block mt-2 text-xs text-blue-600 underline truncate"
                >
                  Uploaded: {user.idDocument.name || "View ID Document"}
                </a>
              )}
            </div>
          </div>

          {responseError && (
            <p className="text-sm text-center mb-4 text-red-500">
              {responseError}
            </p>
          )}
          <Button
            title={"Update Profile"}
            loading={loading}
            type="submit"
            classes={"mt-4 mb-6"}
          />
        </form>
      </div>

      {pendingCountryUpdate && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-amber-700">
              Confirm Country Change
            </h2>
            <p className="text-xs text-zinc-700 leading-relaxed">
              Changing your country to{" "}
              <strong>
                {getCountryByCode(pendingCountryUpdate.country)?.name || pendingCountryUpdate.country}
              </strong>{" "}
              will:
            </p>
            <ul className="text-xs text-zinc-700 list-disc pl-4 space-y-1">
              <li>
                <strong>Invalidate and delete</strong> your uploaded Valid ID documentation.
              </li>
              <li>
                Reset your profile status to <strong>Unverified</strong> (you will need to re-verify).
              </li>
              <li>
                Change your currency to{" "}
                <strong>
                  {getCountryByCode(pendingCountryUpdate.country)?.currencyCode} (
                  {getCountryByCode(pendingCountryUpdate.country)?.currencySymbol})
                </strong>.
              </li>
            </ul>
            <p className="text-xs font-semibold text-zinc-800">
              Do you wish to continue?
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => setPendingCountryUpdate(null)}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => submitProfileUpdate(pendingCountryUpdate)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                {loading ? "Updating..." : "Continue & Update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserEditProfile;
