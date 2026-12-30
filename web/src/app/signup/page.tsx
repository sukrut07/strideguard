import { AccountPage } from "../workspace/account";
export const metadata = {
  title: "Clinician registration",
  robots: { index: false },
};
export default function Signup() {
  return <AccountPage signup />;
}
