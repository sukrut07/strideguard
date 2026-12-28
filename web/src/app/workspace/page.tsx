import Clinic from "./clinic";
export const metadata = {
  title: "Clinical workspace",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Clinic />;
}
