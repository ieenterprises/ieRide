import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Heading, Input } from "../components";
import axios from "axios";
import { useCaptain } from "../contexts/CaptainContext";
import { ArrowLeft, Camera, FileText, Files, ShieldCheck, Trash2, X } from "lucide-react";
import Console from "../utils/console";
import { useAlert } from "../hooks/useAlert";
import { fileToUploadPayload, resolveAssetUrl } from "../utils/fileUpload";
import { COUNTRIES, getCountryByCode } from "../utils/countries";

function CaptainEditProfile() {
  const token = localStorage.getItem("captain_token");
  const [responseError, setResponseError] = useState("");
  const [loading, setLoading] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const { captain, setCaptain } = useCaptain();
  const { alert, showAlert, hideAlert } = useAlert();

  const [profilePicUpload, setProfilePicUpload] = useState(null);
  const [removeProfilePic, setRemoveProfilePic] = useState(false);
  const profilePicInputRef = useRef(null);
  const [idDocUpload, setIdDocUpload] = useState(null);
  const [vehicleDocsUpload, setVehicleDocsUpload] = useState([]);
  const [pendingCountryUpdate, setPendingCountryUpdate] = useState(null);
  const [existingVehicleDocs, setExistingVehicleDocs] = useState(
    () => (Array.isArray(captain?.vehicleDocuments) ? captain.vehicleDocuments : [])
  );

  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm();

  const navigation = useNavigate();

  const handleProfilePicChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRemoveProfilePic(false);
    setProfilePicUpload(await fileToUploadPayload(file));
  };

  const handleDeleteProfilePic = async () => {
    if (profilePicInputRef.current) {
      profilePicInputRef.current.value = "";
    }
    setProfilePicUpload(null);
    setRemoveProfilePic(true);

    if (!captain?.profileImage) return;

    try {
      setDeletingPhoto(true);
      const response = await axios.delete(
        `${import.meta.env.VITE_SERVER_URL}/captain/profile-image`,
        { headers: { token } }
      );
      const updated = response.data?.captain || response.data?.user;
      if (updated) {
        setCaptain(updated);
        localStorage.setItem(
          "captain_userData",
          JSON.stringify({ type: "captain", data: updated })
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
    setIdDocUpload(await fileToUploadPayload(file));
  };

  const handleVehicleDocsChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const payloads = await Promise.all(files.map(fileToUploadPayload));
    setVehicleDocsUpload((prev) => [...prev, ...payloads]);
  };

  const submitCaptainUpdate = async (data) => {
    const captainData = {
      fullname: {
        firstname: data.firstname,
        lastname: data.lastname,
      },
      phone: data.phone,
      country: data.country || captain?.country || "",
      idType: data.idType || "",
      idNumber: data.idNumber || "",
      vehicle: {
        color: data.color,
        number: data.number,
        capacity: data.capacity,
        type: data.type.toLowerCase(),
      },
      existingVehicleDocuments: existingVehicleDocs,
      ...(profilePicUpload
        ? { profileImageUpload: profilePicUpload }
        : removeProfilePic
        ? { removeProfileImage: true }
        : {}),
      ...(idDocUpload ? { idDocumentUpload: idDocUpload } : {}),
      ...(vehicleDocsUpload.length > 0 ? { vehicleDocumentsUpload: vehicleDocsUpload } : {}),
    };
    Console.log(captainData);
    try {
      setLoading(true);
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/captain/update`,
        { captainData },
        {
          headers: {
            token: token,
          },
        }
      );
      if (response.data?.user) {
        setCaptain(response.data.user);
        localStorage.setItem(
          "captain_userData",
          JSON.stringify({ type: "captain", data: response.data.user })
        );
      }
      setPendingCountryUpdate(null);
      Console.log(response);
      navigation("/captain/home");
    } catch (error) {
      setResponseError(
        error.response?.data?.[0]?.msg ||
          error.response?.data?.message ||
          "Failed to update profile"
      );
      Console.log(error.response);
    } finally {
      setLoading(false);
    }
  };

  const updateUserProfile = async (data) => {
    const prevCountry = String(captain?.country || "").trim().toUpperCase();
    const nextCountry = String(data.country || "").trim().toUpperCase();
    if (prevCountry && nextCountry && prevCountry !== nextCountry) {
      setPendingCountryUpdate(data);
      return;
    }
    await submitCaptainUpdate(data);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setResponseError("");
    }, 5000);
    return () => clearTimeout(t);
  }, [responseError]);

  const avatarPreview =
    profilePicUpload?.dataUrl ||
    (!removeProfilePic ? resolveAssetUrl(captain?.profileImage) : "");
  const kycStatus = captain?.kycStatus || "unverified";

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
              <img src={avatarPreview} alt="Driver Profile" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl font-bold">
                {captain?.fullname?.firstname?.[0]}
                {captain?.fullname?.lastname?.[0]}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-zinc-900">Driver Profile Picture</p>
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
          defaultValue={captain?.email}
          disabled={true}
        />
        <form onSubmit={handleSubmit(updateUserProfile)}>
          <Input
            label={"Phone Number"}
            type={"number"}
            name={"phone"}
            register={register}
            error={errors.phone}
            defaultValue={captain?.phone}
          />
          <div className="flex gap-4 -mb-2">
            <Input
              label={"First name"}
              name={"firstname"}
              register={register}
              error={errors.firstname}
              defaultValue={captain?.fullname?.firstname}
            />
            <Input
              label={"Last name"}
              name={"lastname"}
              register={register}
              error={errors.lastname}
              defaultValue={captain?.fullname?.lastname}
            />
          </div>
          <div className="flex gap-4 -my-2">
            <Input
              label={"Vehicle colour"}
              name={"color"}
              register={register}
              error={errors.color}
              defaultValue={captain?.vehicle?.color}
            />
            <Input
              label={"Vehicle capacity"}
              type={"number"}
              name={"capacity"}
              register={register}
              error={errors.capacity}
              defaultValue={captain?.vehicle?.capacity}
            />
          </div>
          <Input
            label={"Vehicle number"}
            name={"number"}
            register={register}
            error={errors.number}
            defaultValue={captain?.vehicle?.number}
          />
          <Input
            label={"Vehicle type"}
            type={"select"}
            options={["Car", "Bike", "Auto", "Bus"]}
            name={"type"}
            register={register}
            error={errors.type}
            defaultValue={captain?.vehicle?.type}
          />

          <div className="my-2">
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-sm">Country</label>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                Currency: {captain?.currency || captain?.walletCurrency || getCountryByCode(captain?.country)?.currencyCode || "USD"}
              </span>
            </div>
            <select
              {...register("country")}
              defaultValue={captain?.country || ""}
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

          {/* Driver Identity & Multi-Document Vehicle Verification */}
          <div className="mt-4 pt-3 border-t space-y-3">
            <h3 className="text-sm font-bold text-zinc-900">
              Driver & Vehicle Verification
            </h3>
            <div>
              <label className="font-semibold text-sm block mb-1">
                Identification Type
              </label>
              <select
                {...register("idType")}
                defaultValue={captain?.idType || "Driver's License"}
                className="w-full bg-zinc-100 px-4 py-3 rounded-lg outline-none text-sm"
              >
                <option value="Driver's License">Driver&apos;s License</option>
                <option value="National ID / NIN">National ID / NIN</option>
                <option value="International Passport">International Passport</option>
                <option value="Voter's Card / State ID">Voter&apos;s Card / State ID</option>
              </select>
            </div>
            <Input
              label={"Identification Number"}
              name={"idNumber"}
              placeholder={"Enter your valid ID number"}
              register={register}
              error={errors.idNumber}
              defaultValue={captain?.idNumber || ""}
            />

            {/* Upload 1: Valid Identification */}
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
              <p className="text-xs font-semibold text-zinc-800 mb-1.5">
                1. Valid Identification Document (Image or PDF)
              </p>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold bg-zinc-900 text-white px-3 py-1.5 rounded-lg cursor-pointer hover:bg-zinc-700">
                <FileText size={14} />
                {idDocUpload ? idDocUpload.name : "Upload Valid ID"}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleIdDocChange}
                  className="hidden"
                />
              </label>
              {captain?.idDocument?.url && !idDocUpload && (
                <a
                  href={resolveAssetUrl(captain.idDocument.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block mt-2 text-xs text-blue-600 underline truncate"
                >
                  Uploaded: {captain.idDocument.name || "View ID Document"}
                </a>
              )}
            </div>

            {/* Upload 2: Multi-Document Vehicle Papers */}
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
              <p className="text-xs font-semibold text-zinc-800 mb-1">
                2. Vehicle Papers / Documents (Multiple Files Allowed)
              </p>
              <p className="text-[11px] text-zinc-500 mb-2">
                Upload Vehicle License, Insurance, Roadworthiness, Hackney Permit, etc.
              </p>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold bg-zinc-900 text-white px-3 py-1.5 rounded-lg cursor-pointer hover:bg-zinc-700">
                <Files size={14} />
                Add Vehicle Documents
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  onChange={handleVehicleDocsChange}
                  className="hidden"
                />
              </label>

              {(existingVehicleDocs.length > 0 || vehicleDocsUpload.length > 0) && (
                <div className="mt-2 space-y-1">
                  {existingVehicleDocs.map((doc, idx) => (
                    <div
                      key={`existing-${idx}`}
                      className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded border"
                    >
                      <a
                        href={resolveAssetUrl(doc.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 underline truncate mr-2"
                      >
                        {doc.name || `Vehicle Document ${idx + 1}`}
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          setExistingVehicleDocs((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-600 hover:text-red-800"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  {vehicleDocsUpload.map((doc, idx) => (
                    <div
                      key={`pending-${idx}`}
                      className="flex items-center justify-between text-xs bg-blue-50 px-2.5 py-1.5 rounded border border-blue-200"
                    >
                      <span className="truncate mr-2 text-blue-900">{doc.name} (new)</span>
                      <button
                        type="button"
                        onClick={() =>
                          setVehicleDocsUpload((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-600 hover:text-red-800"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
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
                <strong>Invalidate and delete</strong> your uploaded Valid ID and Vehicle Documentation.
              </li>
              <li>
                Reset your driver status to <strong>Unverified</strong> (you will need to re-verify).
              </li>
              <li>
                Change your account & wallet currency to{" "}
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
                onClick={() => submitCaptainUpdate(pendingCountryUpdate)}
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

export default CaptainEditProfile;
