import { CONFIG } from "@/config";
import { mediaUrl } from "@/content/Pic";
import { useContent } from "@/content/store";

/** The shop's name, or its logo once there is one. The link around it says where it goes. */
export function Name() {
  const { site } = useContent();
  return site.logo ? <img className="logo-pic" src={mediaUrl(site.logo)} alt={CONFIG.brand} /> : <>{CONFIG.brand}</>;
}
