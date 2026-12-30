import Link from "next/link";

export default function NotFound() {
  return (
    <section className="narrow">
      <small>404 · Page not found</small>
      <h1>We could not find that page</h1>
      <p>
        The requested StrideGuard guide or route does not exist or has moved.
        Use the public library or open the workspace below.
      </p>
      <div className="row">
        <Link className="btn" href="/">
          Back to home
        </Link>
        <Link className="ghost btn" href="/documentation">
          Documentation
        </Link>
        <Link className="ghost btn" href="/workspace">
          Workspace
        </Link>
      </div>
    </section>
  );
}
