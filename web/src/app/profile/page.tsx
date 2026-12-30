import Clinic from "../workspace/clinic";
export const metadata = {
  title: "My profile",
  robots: { index: false, follow: false },
};
export default function ProfilePage() {
  return <Clinic profileOnly />;
}
