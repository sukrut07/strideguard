import { PhoneCamera } from "../workspace/pair";
export const metadata = {
  title: "Phone camera",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default function Page() {
  return <PhoneCamera />;
}
