import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "../components/index";
import { BusinessLogo } from "../components/BusinessLogo";
import background from "/get_started_illustration.jpg";
import { useNavigate } from "react-router-dom";

function GetStarted() {
  const navigate = useNavigate();
  useEffect(() => {
    const userData = localStorage.getItem("userData");
    if (userData) {
      if (JSON.parse(userData).type == "user") {
        navigate("/home");
      } else if (JSON.parse(userData).type == "captain") {
        navigate("/captain/home");
      }
    }
  }, []);
  return (
    <div
      className="flex flex-col justify-between w-full h-full bg-cover bg-center"
      style={{ backgroundImage: `url(${background})` }}
    >
      <div className="m-4 self-start flex items-center gap-2 bg-white/95 backdrop-blur px-3 py-1.5 rounded-full shadow-md">
        <BusinessLogo size={32} />
        <span className="text-sm font-bold tracking-tight text-black">ieRide</span>
      </div>
      
      <div
        className="flex flex-col bg-white p-4 pb-8 gap-8 rounded-t-lg
      "
      >
        <h1 className="text-2xl font-semibold">Get started with ieRide</h1>
        <Button
          title={"Continue"}
          path={"/login"}
          type={"link"}
          icon={<ArrowRight />}
        />
      </div>
    </div>
  );
}

export default GetStarted;
