export default function Loading() {
  return (
    <section role="status" className="narrow" aria-busy="true">
      <p>Opening workspace…</p>
      {[70, 100, 85].map((width) => (
        <div
          key={width}
          aria-hidden="true"
          style={{
            width: width + "%",
            background: "currentColor",
            opacity: 0.1,
            height: "1.25rem",
            marginBlock: "1rem",
            borderRadius: "0.4rem",
          }}
        />
      ))}
    </section>
  );
}
