import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { BusinessLogo } from "./BusinessLogo";

function Heading({ title, backTo = null }) {
  return (
    <div className="flex items-center justify-between w-full mb-6">
      <div className="flex items-center gap-2">
        {backTo && (
          <Link
            to={backTo}
            title="Back to Get Started"
            className="p-1.5 rounded-full hover:bg-zinc-100 text-zinc-800 transition-colors"
          >
            <ArrowLeft size={22} />
          </Link>
        )}
        <h1 className="text-3xl font-bold">{title}</h1>
      </div>
      <BusinessLogo size={40} />
    </div>
  );
}

export default Heading;
