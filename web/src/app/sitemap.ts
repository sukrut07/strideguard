import { site, library } from "./library";
export default function sitemap() {
  return ["", ...library.map((a) => a[0])].map((path) => ({
    url: site + "/" + path,
  }));
}
