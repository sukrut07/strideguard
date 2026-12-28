import Live from "./live";
export const metadata = {
  title: "Live pose detector",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Live />;
}
