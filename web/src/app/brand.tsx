import Image from "next/image";

export default function Brand() {
  return (
    <>
      <Image
        className="stride-mark"
        src="/strideguard-192.png"
        width={36}
        height={36}
        alt=""
        unoptimized
      />
      <span>StrideGuard</span>
    </>
  );
}
