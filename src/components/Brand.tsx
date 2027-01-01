import { ArrowLeftRight } from "lucide-react";
import { Link } from "react-router-dom";
export function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="SplitSmart home">
      <span className="brand-mark">
        <ArrowLeftRight size={22} />
      </span>
      SplitSmart<span className="brand-dot">.</span>
    </Link>
  );
}
