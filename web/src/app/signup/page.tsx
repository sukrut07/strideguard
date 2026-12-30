import { AccountPage } from "../workspace/account";
export const metadata = {
  title: "Create account",
  robots: { index: false },
};
export default function Signup() {
  return <AccountPage signup />;
}
