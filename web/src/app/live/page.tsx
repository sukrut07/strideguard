import LiveRedirect from "./redirect";

export const metadata = {
  title: "Live detection",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <LiveRedirect />;
}
